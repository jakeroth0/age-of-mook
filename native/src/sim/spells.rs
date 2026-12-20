// One independent spellbook per seat. Keep draw order and timing in the
// simulation, not the open/closed state of a particular HUD.
use super::*;
use crate::cards::CARDS;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Book {
    pub hand: [usize; 3],
    pub draw: Vec<usize>,
    pub discard: Vec<usize>,
    seed: u32,
    pub mana: u8,
    pub regen: u32,
    pub lock: u32,
    pub cycle: u32,
}

impl Default for Book {
    fn default() -> Self {
        Self {
            hand: [0, 1, 2],
            draw: vec![3, 4, 5],
            discard: Vec::new(),
            seed: 1,
            mana: 5,
            regen: 0,
            lock: 0,
            cycle: 0,
        }
    }
}

#[derive(Clone, Copy, Debug)]
pub struct SpellCast {
    pub tick: u32,
    pub card: usize,
    pub at: (f32, f32),
}

impl Book {
    pub(super) fn advance(&mut self, age: u8) {
        self.lock = self.lock.saturating_sub(1);
        self.cycle = self.cycle.saturating_sub(1);
        if self.mana < 4 + age {
            self.regen += 1;
            if self.regen == 100 {
                self.mana += 1;
                self.regen = 0;
            }
        } else {
            self.regen = 0;
        }
    }

    pub(super) fn spend(&mut self, cost: u8) -> Outcome {
        if self.lock > 0 {
            return Err("Spellbook recharging");
        }
        if self.mana < cost {
            return Err("Not enough mana");
        }
        self.mana -= cost;
        self.lock = 40;
        Ok(())
    }

    fn replace(&mut self, slot: usize) {
        // Only shuffle the previous discards; never redraw the card just
        // spent. Use the same private 32-bit sequence as game/spells.js.
        if self.draw.is_empty() {
            std::mem::swap(&mut self.draw, &mut self.discard);
            for i in (1..self.draw.len()).rev() {
                self.seed = self.seed.wrapping_mul(1664525).wrapping_add(1013904223);
                let j = (self.seed >> 16) as usize % (i + 1);
                self.draw.swap(i, j);
            }
        }
        self.discard.push(self.hand[slot]);
        self.hand[slot] = self.draw.remove(0);
    }
}

impl Game {
    fn validate_card(&self, owner: usize, slot: usize, card: usize) -> Outcome {
        let p = &self.players[owner];
        if self.winner.is_some() || p.dead {
            return Err("No active Town Center");
        }
        if owner != 4 {
            return Err("Only Husky has a spellbook");
        }
        if p.book.hand.get(slot) != Some(&card) {
            return Err("Card no longer in hand");
        }
        Ok(())
    }

    pub fn cycle_card(&mut self, slot: usize, card: usize) -> Outcome {
        self.validate_card(self.human, slot, card)?;
        let b = &mut self.players[self.human].book;
        if b.cycle > 0 {
            return Err("Cycle recharging");
        }
        b.replace(slot);
        b.cycle = 200;
        Ok(())
    }

    // Shared with the placement preview. Test every enemy independently
    // so a spell centered on the edge of the fog cannot reveal or hit it.
    pub fn spell_targets(&self, card: usize, x: f32, y: f32) -> Vec<usize> {
        self.targets_for(self.human, card, x, y)
    }

    fn targets_for(&self, p: usize, card: usize, x: f32, y: f32) -> Vec<usize> {
        let Some(spec) = CARDS.get(card) else {
            return vec![];
        };
        if !valid(x, y) || !self.point_in_sight(p, x, y) {
            return vec![];
        }
        let friendly = matches!(card, 1 | 3 | 5);
        let mut ids: Vec<_> = self
            .entities
            .iter()
            .enumerate()
            .filter_map(|(i, e)| {
                if e.p >= NEUTRAL
                    || e.hp <= 0
                    || e.sheltered
                    || (self.players[e.p].team == self.players[p].team) != friendly
                    || e.dist2(x, y) > spec.radius * spec.radius
                    || !(match card {
                        1 => e.kind.unit() && e.hp < e.max_hp,
                        4 => matches!(e.kind, Siege | Tower | Castle),
                        _ => e.kind.unit(),
                    })
                    || !self.point_in_sight(p, e.x, e.y)
                {
                    return None;
                }
                Some(i)
            })
            .collect();
        ids.sort_unstable_by(|&a, &b| {
            self.entities[a]
                .dist2(x, y)
                .total_cmp(&self.entities[b].dist2(x, y))
                .then(a.cmp(&b))
        });
        ids.truncate(spec.limit);
        ids
    }

    pub fn spell(&mut self, slot: usize, card: usize, x: f32, y: f32) -> Outcome {
        self.spell_for(self.human, slot, card, x, y)
    }

    // Match the LAN bot. Reserve Flash for large groups, otherwise use
    // cards only around frontline troops engaged with a visible enemy.
    pub(super) fn bot_spell(&mut self, p: usize, friend: (f32, f32), foe: (f32, f32)) {
        let b = &self.players[p].book;
        if b.lock > 0 || b.mana < 2 || !self.point_in_sight(p, foe.0, foe.1) {
            return;
        }
        if self.players[p].cooldown == 0
            && b.mana >= 5
            && self.targets_for(p, 0, foe.0, foe.1).len() >= 4
        {
            let _ = self.power_for(p, foe.0, foe.1);
            return;
        }
        for (slot, card) in b.hand.into_iter().enumerate() {
            if b.mana < CARDS[card].cost {
                continue;
            }
            let (x, y) = if matches!(card, 1 | 3 | 5) {
                friend
            } else {
                foe
            };
            let minimum = if matches!(card, 1 | 4) { 1 } else { 2 };
            if self.targets_for(p, card, x, y).len() >= minimum {
                let _ = self.spell_for(p, slot, card, x, y);
                break;
            }
        }
    }

    fn spell_for(&mut self, p: usize, slot: usize, card: usize, x: f32, y: f32) -> Outcome {
        self.validate_card(p, slot, card)?;
        if !valid(x, y) || !self.point_in_sight(p, x, y) {
            return Err("Scout this area first");
        }
        let targets = self.targets_for(p, card, x, y);
        if targets.is_empty() {
            return Err("No valid targets in range");
        }
        let spec = CARDS[card];
        let book = &mut self.players[p].book;
        book.spend(spec.cost)?;
        book.replace(slot);
        // AI makes decisions before movement within the current tick.
        let expires = self.tick + spec.duration.saturating_sub(u32::from(p != self.human));
        for i in targets {
            let e = &mut self.entities[i];
            match card {
                0 | 4 => self.hurt(i, spec.value as i32),
                1 => e.hp = (e.hp + spec.value as i32).min(e.max_hp),
                2 => e.stun = e.stun.max(spec.duration),
                3 => e.trail_until = expires,
                5 => {
                    e.shield = spec.value as i32;
                    e.shield_until = expires;
                }
                _ => unreachable!(),
            }
        }
        self.spell_fx[p] = Some(SpellCast {
            tick: self.tick,
            card,
            at: (x, y),
        });
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn draw(g: &mut Game, n: usize) {
        for slot in 0..n {
            g.players[4].book.cycle = 0;
            g.cycle_card(slot, slot).unwrap();
        }
    }

    #[test]
    fn owner_and_stale_orders_are_checked_before_any_changes() {
        let mut g = Game::new(1, 3);
        assert!(g.cycle_card(0, 0).is_err());
        assert!(g.spell(0, 0, 40., 40.).is_err());
        let mut g = Game::new(4, 3);
        let before = g.players[4].book.clone();
        assert!(g.spell(3, 0, 40., 40.).is_err());
        assert!(g.spell(0, 0, f32::NAN, 40.).is_err());
        assert!(g.spell(1, 0, 40., 40.).is_err());
        assert!(g.cycle_card(2, 1).is_err());
        assert_eq!(g.players[4].book, before);
        for (i, expected) in [3, 4, 5, 2, 0, 1, 3, 5, 4].into_iter().enumerate() {
            let slot = i % 3;
            let old = g.players[4].book.hand[slot];
            g.cycle_card(slot, old).unwrap();
            assert_eq!(g.players[4].book.hand[slot], expected);
            assert_eq!(g.players[4].book.mana, 5);
            assert_eq!(g.players[4].book.cycle, 200);
            assert!(g.cycle_card(slot, expected).is_err());
            g.players[4].book.cycle = 0;
            assert!(g.cycle_card(slot, old).is_err());
            let b = &g.players[4].book;
            let mut deck = b.hand.to_vec();
            deck.extend(&b.draw);
            deck.extend(&b.discard);
            deck.sort();
            assert_eq!(deck, [0, 1, 2, 3, 4, 5]);
        }
        assert_eq!(g.players[1].book, before);
    }

    #[test]
    fn flash_spells_and_free_cycle_follow_match_ticks() {
        let mut g = Game::new(4, 3);
        let home = &g.entities[g.players[4].keep];
        let (x, y) = (home.x, home.y);
        let i = g.spawn(4, Scout, x + 1., y);
        for _ in 0..95 {
            g.step();
        }
        assert_eq!(g.players[4].book.regen, 0);
        g.cycle_card(0, 0).unwrap();
        g.spell(0, 3, x, y).unwrap();
        assert_eq!(g.entities[i].trail_until, 155);
        assert_eq!(g.players[4].book.mana, 3);
        assert_eq!(g.spell_fx[4].unwrap().at, (x, y));
        for _ in 0..39 {
            g.step();
        }
        assert!(g.spell_fx[4].is_none());
        assert_eq!(g.players[4].book.lock, 1);
        assert!(g.power(x, y).is_err());
        for _ in 0..60 {
            g.step();
        }
        assert_eq!(g.players[4].book.lock, 0);
        assert_eq!(g.players[4].book.mana, 3);
        assert!(g.power(x, y).is_err());
        g.step();
        assert_eq!(g.players[4].book.mana, 4);
        for _ in 0..100 {
            g.step();
        }
        assert_eq!(g.players[4].book.cycle, 0);
        g.power(x, y).unwrap();
        assert_eq!(g.players[4].cooldown, 500);
        assert_eq!(g.players[4].book.lock, 40);
        assert_eq!(g.players[4].book.mana, 0);
        g.cycle_card(1, 1).unwrap();
        g.players[4].age = 4;
        for _ in 0..500 {
            g.step();
        }
        assert_eq!(g.players[4].book.mana, 5);
        assert_eq!(g.players[4].cooldown, 0);
        for _ in 0..400 {
            g.step();
        }
        assert_eq!(g.players[4].book.mana, 8);
    }

    #[test]
    fn flash_leaves_time_for_a_counterattack() {
        let mut g = Game::new(4, 3);
        g.spawn(4, Scout, 39., 40.);
        let troop = g.spawn(1, Rider, 40., 40.);
        let tower = g.spawn(1, Tower, 41., 40.);
        g.power(40., 40.).unwrap();
        assert_eq!(g.entities[troop].stun, 20);
        assert_eq!(g.entities[tower].stun, 60);
        assert_eq!(g.players[4].book.mana, 0);
        assert!(g.spell(0, 0, 40., 40.).is_err());
    }

    #[test]
    fn no_information_or_damage_spills_across_fog() {
        let mut g = Game::new(4, 3);
        let u = g.spawn(4, Worker, 30., 40.);
        let x = 30. + g.entities[u].sight_radius(1) as f32;
        let target = g.spawn(1, Archer, x + 1., 40.);
        assert!(g.point_in_sight(4, x, 40.));
        assert!(!g.point_in_sight(4, x + 1., 40.));
        assert!(g.spell(0, 0, x, 40.).is_err());
        assert!(g.spell(2, 2, x + 1., 40.).is_err());
        assert!(g.power(x + 1., 40.).is_err());
        assert_eq!(g.players[4].book, Book::default());
        g.power(x, 40.).unwrap();
        assert_eq!(g.entities[target].stun, 0);
        assert_eq!(g.players[4].deeds, 0);
    }

    #[test]
    fn damage_targets_nearest_then_id_and_preserves_allies() {
        let mut g = Game::new(4, 1);
        let ally = g.spawn(5, Archer, 40., 40.);
        let far = g.spawn(1, Archer, 43., 40.);
        let foes: Vec<_> = (0..6).map(|_| g.spawn(1, Archer, 41., 40.)).collect();
        g.entities[foes[0]].hp = 10;
        let count = g.players[1].pop;
        assert_eq!(g.spell_targets(0, 40., 40.), foes[..5]);
        g.spell(0, 0, 40., 40.).unwrap();
        assert_eq!(g.players[1].pop, count - 1);
        assert_eq!(g.entities[foes[0]].hp, 0);
        for i in &foes[1..5] {
            assert_eq!(g.entities[*i].hp, 36);
        }
        for i in [foes[5], far, ally] {
            assert_eq!(g.entities[i].hp, 60);
        }
        assert_eq!(g.players[4].book.mana, 1);
        assert_eq!(g.players[4].book.hand, [3, 1, 2]);
    }

    #[test]
    fn campfire_only_heals_wounded_friends_and_ice_never_shortens_stun() {
        let mut g = Game::new(4, 1);
        let allies: Vec<_> = (0..6).map(|_| g.spawn(5, Archer, 40., 40.)).collect();
        let foes: Vec<_> = (0..6).map(|_| g.spawn(1, Archer, 40., 40.)).collect();
        g.entities[foes[0]].stun = 75;
        g.entities[foes[0]].hp = 30;
        assert!(g.spell(1, 1, 40., 40.).is_err());
        for &i in &allies {
            g.entities[i].hp = 30;
        }
        g.entities[allies[0]].hp = 58;
        g.players[4].book.mana = 6;
        g.spell(1, 1, 40., 40.).unwrap();
        assert_eq!(g.entities[allies[0]].hp, 60);
        assert_eq!(g.entities[allies[4]].hp, 54);
        assert_eq!(g.entities[allies[5]].hp, 30);
        assert_eq!(g.entities[foes[0]].hp, 30);
        assert!(g.spell(2, 2, 40., 40.).is_err());
        g.players[4].book.lock = 0;
        g.spell(2, 2, 40., 40.).unwrap();
        assert_eq!(g.entities[foes[0]].stun, 75);
        assert_eq!(g.entities[foes[3]].stun, 20);
        assert_eq!(g.entities[foes[4]].stun, 0);
        assert_eq!(g.entities[allies[0]].stun, 0);
    }

    #[test]
    fn fault_line_selects_exactly_one_enemy_defense_or_siege() {
        let mut g = Game::new(4, 1);
        draw(&mut g, 2);
        g.spawn(5, Tower, 40., 40.);
        g.spawn(1, Archer, 40., 40.);
        g.spawn(1, Keep, 40., 40.);
        assert!(g.spell(1, 4, 40., 40.).is_err());
        let tower = g.spawn(1, Tower, 42., 40.);
        let siege = g.spawn(1, Siege, 41., 40.);
        let hp = g.entities[siege].hp;
        g.spell(1, 4, 40., 40.).unwrap();
        assert_eq!(g.entities[siege].hp, hp - 95);
        assert_eq!(g.entities[tower].hp, g.entities[tower].max_hp);
    }

    #[test]
    fn stonebark_absorbs_once_and_expires_without_touching_health() {
        let mut g = Game::new(4, 1);
        draw(&mut g, 3);
        let allies: Vec<_> = (0..5).map(|_| g.spawn(5, Archer, 40., 40.)).collect();
        g.spell(2, 5, 40., 40.).unwrap();
        assert_eq!(g.entities[allies[4]].shield, 0);
        g.hurt(allies[0], 7);
        assert_eq!(g.entities[allies[0]].shield, 11);
        g.hurt(allies[0], 15);
        assert_eq!(g.entities[allies[0]].hp, 56);
        assert_eq!(g.entities[allies[0]].shield, 0);
        g.tick = 70;
        g.hurt(allies[1], 5);
        assert_eq!(g.entities[allies[1]].hp, 60);
        g.step();
        g.hurt(allies[1], 5);
        assert_eq!(g.entities[allies[1]].hp, 55);
        assert_eq!(g.entities[allies[1]].shield, 0);
    }

    #[test]
    fn trail_rush_never_stacks_with_coconut_charge() {
        fn stride(rush: bool, charge: bool) -> f32 {
            let mut g = Game::new(4, 1);
            let i = g.spawn(5, Scout, 40.5, 40.5);
            if rush {
                draw(&mut g, 1);
                g.spell(0, 3, 40.5, 40.5).unwrap();
            }
            if charge {
                g.power_for(5, 40.5, 40.5).unwrap();
            }
            g.walk(i, 43.5, 40.5, 0.);
            g.entities[i].x - 40.5
        }
        let boost = stride(true, false);
        assert!((boost / stride(false, false) - 1.35).abs() < 0.001);
        assert_eq!(boost, stride(true, true));
    }

    #[test]
    fn bots_play_only_from_their_own_book() {
        let mut g = Game::new(1, 3);
        g.spawn(4, Archer, 40., 40.);
        g.spawn(1, Archer, 41., 40.);
        g.spawn(1, Archer, 42., 40.);
        g.bot_spell(4, (40., 40.), (41., 40.));
        assert_eq!(g.spell_fx[4].unwrap().card, 0);
        assert_eq!(g.players[4].book.mana, 1);
        assert_eq!(g.players[1].book, Book::default());
    }
}
