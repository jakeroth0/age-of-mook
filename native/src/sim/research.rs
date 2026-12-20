use super::*;
use crate::paths::RESEARCH;

#[derive(Clone, Copy, Default, Debug)]
pub(super) struct Benefits {
    pub(super) food: i32,
    pub(super) wood: i32,
    pub(super) gold: i32,
    pub(super) stone: i32,
    pub(super) speed: u32,
    pub(super) tower: i32,
    pub(super) melee: i32,
    pub(super) ranged: i32,
    pub(super) armor: i32,
    pub(super) plates: i32,
    pub(super) spear: i32,
    pub(super) archer: i32,
    pub(super) rider: i32,
    pub(super) siege: i32,
}
impl Benefits {
    pub(super) fn add(&mut self, effect: &str, value: i32) {
        match effect {
            "food" => self.food += value,
            "wood" => self.wood += value,
            "gold" => self.gold += value,
            "stone" => self.stone += value,
            "speed" => self.speed += value as u32,
            "tower" => self.tower += value,
            "melee" => self.melee += value,
            "ranged" => self.ranged += value,
            "armor" => self.armor += value,
            "plates" => self.plates += value,
            "spear" => self.spear += value,
            "archer" => self.archer += value,
            "rider" => self.rider += value,
            "siege" => self.siege += value,
            _ => panic!("Unknown technology {effect}"),
        }
    }
    pub(super) fn damage(&self, k: Kind) -> f32 {
        (match k {
            Spear => self.melee + self.spear,
            Rider => self.melee + self.rider,
            Archer => self.ranged + self.archer,
            Siege => self.siege,
            Tower | Castle | Keep => self.tower,
            _ => 0,
        }) as f32
    }
    pub(super) fn resistance(&self, weapon: Kind, defender: Kind) -> i32 {
        if !matches!(defender, Spear | Rider | Scout | Archer | Siege) {
            return 0;
        }
        if matches!(weapon, Archer | Siege | Tower | Keep | Castle) {
            self.plates
        } else {
            self.armor
        }
    }
}
impl Game {
    pub fn can_research(&self, id: u32, tech: usize) -> Outcome {
        self.check_tech(self.human, id, tech)
    }
    pub(super) fn check_tech(&self, p: usize, id: u32, index: usize) -> Outcome {
        let tech = RESEARCH.get(index).ok_or("Unknown technology")?;
        let n = id as usize;
        if !self.owned(p, n)
            || self.entities[n].kind != tech.building
            || self.entities[n].progress < 1.
        {
            return Err("Select a completed research site");
        }
        let player = &self.players[p];
        if tech.age > player.age {
            return Err(match tech.age {
                4 => "Requires Age IV",
                3 => "Requires Age III",
                _ => "Requires Age II",
            });
        }
        if let Some((owner, side)) = tech.path {
            if owner != p || player.choices[tech.age as usize - 2] != Some(side) {
                return Err("Requires a different clan or age path");
            }
        }
        if player.researched[index] {
            return Err("Already researched");
        }
        if let Some(required) = tech.requires {
            if !player.researched[required] {
                return Err("Previous tier required");
            }
        }
        if self.buildings.iter().any(|&b| {
            let e = &self.entities[b];
            e.p == p && e.hp > 0 && e.queue.iter().any(|j| j.tech == Some(index))
        }) {
            return Err("Research already queued");
        }
        if self.entities[n].queue.len() >= 6 {
            return Err("Queue full");
        }
        let [f, w, g] = tech.cost;
        if player.food < f || player.wood < w || player.gold < g {
            return Err("Not enough resources");
        }
        Ok(())
    }
    pub fn research(&mut self, id: u32, tech: usize) -> Outcome {
        self.research_for(self.human, id, tech)
    }
    pub(super) fn research_for(&mut self, p: usize, id: u32, index: usize) -> Outcome {
        self.check_tech(p, id, index)?;
        let tech = RESEARCH[index];
        self.enqueue(p, id as usize, tech.building, tech.ticks, tech.cost)?;
        self.entities[id as usize].queue.last_mut().unwrap().tech = Some(index);
        Ok(())
    }
}
