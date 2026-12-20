// Elimination is still decisive. Objective clocks advance once at the end
// of a living tick, never on a UI refresh or from repeated power commands.
use super::*;

pub const HOLD_TICKS: u32 = 1200;

impl Game {
    pub(super) fn tick_objectives(&mut self) {
        let mut relics = [0; CLANS];
        let mut monuments = [false; CLANS];
        for p in &self.players {
            if !p.dead {
                relics[p.team] += p.relics;
            }
        }
        for &n in &self.buildings {
            let b = &self.entities[n];
            if b.kind == Monument && b.hp > 0 && b.progress >= 1. && !self.players[b.p].dead {
                monuments[b.p] = true;
            }
        }
        // Each team shares its relic tally. Monuments must survive separately,
        // even if a second teammate finishes a monument while one is burning.
        for index in 0..CLANS {
            self.relic_ticks[index] = if relics[index] >= 3 {
                self.relic_ticks[index] + 1
            } else {
                0
            };
            self.monument_ticks[index] = if monuments[index] {
                self.monument_ticks[index] + 1
            } else {
                0
            };
        }
        for (p, owner) in self.players.iter().enumerate() {
            if owner.dead {
                continue;
            }
            if self.relic_ticks[owner.team] >= HOLD_TICKS {
                self.winner = Some(p);
                self.victory = Some(Relic);
                return;
            }
            if self.monument_ticks[p] >= HOLD_TICKS {
                self.winner = Some(p);
                self.victory = Some(Monument);
                return;
            }
        }
    }
    /// Team, objective, ticks remaining. Only the leading Monument counts
    /// for each team on the HUD. A destroyed one never transfers its time.
    pub fn countdowns(&self) -> Vec<(usize, Kind, u32)> {
        if !self.objectives {
            return vec![];
        }
        let mut out = vec![];
        for team in 0..CLANS {
            let time = self.relic_ticks[team];
            if time > 0 {
                out.push((team, Relic, HOLD_TICKS.saturating_sub(time)));
            }
            let best = self
                .players
                .iter()
                .enumerate()
                .filter(|(_, p)| p.team == team && !p.dead)
                .map(|(p, _)| self.monument_ticks[p])
                .max()
                .unwrap_or(0);
            if best > 0 {
                out.push((team, Monument, HOLD_TICKS.saturating_sub(best)));
            }
        }
        out.sort_by_key(|entry| entry.2);
        out
    }
}
