// The same catalog drives the pre-game preview, the pause-and-plan overlay,
// and in-battle research. Commands always go through the live simulation.
use super::*;
use crate::paths::{Tech, PATHS, RESEARCH};

const CATEGORIES: [Kind; 11] = [
    Keep, Mill, Lumber, Mine, Market, Barracks, Range, Stable, Workshop, Blacksmith, University,
];

fn price(values: [i32; 3]) -> String {
    values
        .into_iter()
        .zip(["food", "wood", "gold"])
        .filter(|(count, _)| *count > 0)
        .map(|(count, name)| format!("{count} {name}"))
        .collect::<Vec<_>>()
        .join("   ")
}

fn emblem(effect: &str) -> Kind {
    match effect {
        "spear" | "melee" => Spear,
        "ranged" | "archer" => Archer,
        "rider" => Rider,
        "food" => Farm,
        "gold" => Market,
        "stone" => Stone,
        "wood" => Lumber,
        "siege" => Siege,
        "tower" => Castle,
        "armor" | "plates" => Blacksmith,
        _ => University,
    }
}

impl App {
    pub(crate) fn review_tree(&mut self, c: &mut Canvas) {
        self.action(Tree);
        self.render(c);
        c.save("ages.ppm");
        self.action(Research(Blacksmith));
        self.render(c);
        c.save("blacksmith.ppm");
        self.action(Research(Barracks));
        self.render(c);
        c.save("barracks.ppm");
        self.action(Back);
    }

    fn built(&self, kind: Kind) -> impl Iterator<Item = &Entity> {
        self.game
            .entities
            .iter()
            .filter(move |e| e.kind == kind && e.p == self.me && e.hp > 0 && e.progress == 1.)
    }

    pub(super) fn research_host(&self) -> Option<u32> {
        // A specific selection takes priority. From the overview, use the
        // shortest active queue with a stable tie-break.
        self.built(self.council)
            .min_by_key(|e| {
                (
                    self.selected.first() != Some(&e.id),
                    e.queue.iter().map(|job| job.left).sum::<u32>(),
                    e.id,
                )
            })
            .map(|e| e.id)
    }

    pub(super) fn council_result(&mut self, result: Result<(), &'static str>) {
        match result {
            Err(message) => self.council_error = message.to_string(),
            Ok(()) => {
                if let Some(id) = self.research_host() {
                    self.selected = vec![id];
                    self.build_tab = 0;
                }
                self.sound.cue(0);
                self.page = self.back;
                self.note("Queued. Select the building and press Delete to cancel its last order.");
            }
        }
    }

    fn path_visible(&self, tech: &Tech) -> bool {
        tech.path.is_none_or(|(clan, side)| {
            clan == self.me
                && (self.back == Page::Home
                    || self.game.players[self.me].choices[tech.age as usize - 2] == Some(side))
        })
    }

    pub(super) fn research_indices(&self) -> Vec<usize> {
        let mut indices = RESEARCH
            .iter()
            .enumerate()
            .filter(|(_, t)| t.building == self.council && self.path_visible(t))
            .map(|(idx, _)| idx)
            .collect::<Vec<_>>();
        // Align each upgrade with its prerequisite in a single row.
        indices.sort_by_key(|&i| (RESEARCH[i].requires.unwrap_or(i), i));
        indices
    }

    pub(super) fn draw_council(&mut self, c: &mut Canvas) {
        let preview = self.back == Page::Home;
        let r = (52, 35, 1176, 650);
        panel(c, r, 0x1a3042, MIDNIGHT);
        c.border(r, BRASS);
        c.border((57, 40, 1166, 640), 0x4b4c41);
        c.blit(1060 + self.me, (78, 55, 45, 61), false, 256);
        c.border((77, 54, 47, 63), GOLD);
        c.rect((78, 110, 45, 6), c.player_color(self.me));
        c.text(139, 76, "CLAN TECHNOLOGIES", 14, GOLD, 1);
        c.text(139, 108, NAMES[self.me], 26, PAPER, 2);
        self.button(c, (1074, 66, 122, 38), Back, "Esc   Back", 0);
        let player = &self.game.players[self.me];
        if preview {
            c.text(
                601,
                92,
                "Preview the choices before starting a skirmish.",
                18,
                SOFT,
                0,
            );
        } else {
            let stocks = [
                ("Age", AGES[player.age as usize - 1].to_string()),
                ("Food", player.food.to_string()),
                ("Wood", player.wood.to_string()),
                ("Gold", player.gold.to_string()),
                ("Stone", player.stone.to_string()),
            ];
            for (i, (name, value)) in stocks.into_iter().enumerate() {
                let x = 507 + i as i32 * 110;
                c.rect((x - 16, 66, 1, 37), BORDER);
                c.text(x, 77, name, 14, SOFT, 0);
                c.text(x, 103, &value, 19, PAPER, 1);
            }
        }
        c.rect((78, 130, 1117, 1), PATINA);
        for (i, k) in CATEGORIES.into_iter().enumerate() {
            let y = 146 + 44 * i as i32;
            let hit = (78, y, 231, 41);
            let hover = inside(hit, self.pos);
            let active = k == self.council;
            let built = preview || self.built(k).next().is_some();
            tab(c, hit, hover, active, false);
            specimen(c, sprite(self.me, k), (86, y + 3, 40, 34));
            let text = if k == Keep { "Age choices" } else { label(k) };
            c.text(
                136,
                y + 26,
                text,
                15,
                if active || hover {
                    GOLD
                } else if built {
                    PAPER
                } else {
                    SOFT
                },
                1,
            );
            if !preview {
                let (done, total) = if k == Keep {
                    (player.age as usize - 1, 3)
                } else {
                    RESEARCH
                        .iter()
                        .enumerate()
                        .filter(|(_, t)| t.building == k && self.path_visible(t))
                        .fold((0, 0), |(have, max), (i, _)| {
                            (have + usize::from(player.researched[i]), max + 1)
                        })
                };
                c.center(
                    284,
                    y + 26,
                    &format!("{done}/{total}"),
                    13,
                    if done == total { SEA } else { SOFT },
                    1,
                );
            }
            self.controls.push((hit, Research(k)));
        }
        if self.council == Keep {
            self.draw_paths(c, preview);
        } else {
            self.draw_research(c, preview);
        }
        let text = if !self.council_error.is_empty() {
            &self.council_error
        } else if preview {
            "Return to the clan screen to change your clan. The tech tree is also available in battle with T."
        } else if self.council == Keep {
            "Choose a permanent bonus and unlock a unique technology at each age."
        } else {
            "Click a technology to queue it at a finished building. Research applies to your whole clan."
        };
        c.rect((78, 640, 1117, 1), PATINA);
        c.text(
            80,
            663,
            text,
            fit(text, 16, 910, 0),
            if self.council_error.is_empty() {
                SOFT
            } else {
                RED
            },
            0,
        );
        c.text(
            1074,
            663,
            if preview { "PREVIEW" } else { "PAUSED" },
            14,
            SEA,
            1,
        );
    }

    fn draw_paths(&mut self, c: &mut Canvas, preview: bool) {
        let p = &self.game.players[self.me];
        let pending = self
            .built(Keep)
            .flat_map(|e| &e.queue)
            .find_map(|j| j.choice);
        for (row, pair) in PATHS[self.me].iter().enumerate() {
            let y = 146 + row as i32 * 162;
            let selected = if preview { None } else { p.choices[row] };
            let next = !preview && p.age as usize == row + 1;
            let cost = age_cost(1 + row as u8);
            let can_pay = p.food >= cost[0] && p.wood >= cost[1] && p.gold >= cost[2];
            let enabled = next && pending.is_none();
            let color = if next {
                GOLD
            } else if selected.is_some() {
                SEA
            } else {
                SOFT
            };
            c.text(340, y + 20, &format!("AGE {}", AGES[row + 1]), 17, color, 1);
            let benefits = [
                "Guards, rams, monks, trade and stone walls",
                "Castles, crossbows and elite units",
                "University and advanced tactics",
            ];
            let unlocks = if row == 2 && self.game.objectives {
                "University, Monument and advanced tactics"
            } else {
                benefits[row]
            };
            c.text(432, y + 20, unlocks, 15, SOFT, 0);
            let cost_text = price(cost);
            c.text(
                1195 - Canvas::width(&cost_text, 15, 1),
                y + 20,
                &cost_text,
                15,
                if enabled && !can_pay { RED } else { PAPER },
                1,
            );
            for (col, path) in pair.iter().enumerate() {
                let x = 340 + col as i32 * 434;
                let hit = (x, y + 32, 421, 112);
                let active = selected == Some(col);
                let queued = next && pending == Some(col);
                let other = selected.is_some() && !active || next && pending.is_some() && !queued;
                let hover = inside(hit, self.pos) && enabled;
                tab(c, hit, hover, active || queued, false);
                if enabled {
                    c.border(hit, if hover { PAPER } else { BRASS })
                }
                let icon = emblem(path.effect);
                let icon_id = if icon == Siege && self.me == 0 && row == 0 {
                    900
                } else {
                    sprite(self.me, icon)
                };
                specimen(c, icon_id, (x + 10, y + 43, 91, 90));
                c.text(
                    x + 113,
                    y + 58,
                    path.name,
                    fit(path.name, 20, 296, 2),
                    if other { SOFT } else { PAPER },
                    2,
                );
                c.text(
                    x + 113,
                    y + 81,
                    path.desc,
                    fit(path.desc, 15, 296, 0),
                    if active { SEA } else { SOFT },
                    0,
                );
                if let Some(tech) = RESEARCH
                    .iter()
                    .find(|t| t.path == Some((self.me, col)) && t.age as usize == row + 2)
                {
                    let line = format!("Unlocks {} at {}", tech.name, label(tech.building));
                    c.text(
                        x + 113,
                        y + 103,
                        &line,
                        fit(&line, 14, 296, 0),
                        if other { SOFT } else { PAPER },
                        0,
                    );
                }
                let state = if preview {
                    "CLAN BONUS"
                } else if active {
                    "CHOSEN"
                } else if queued {
                    "QUEUED"
                } else if other {
                    "ALTERNATIVE"
                } else if enabled {
                    if col == 0 {
                        "1    CHOOSE"
                    } else {
                        "2    CHOOSE"
                    }
                } else {
                    "LOCKED"
                };
                c.text(
                    x + 113,
                    y + 130,
                    state,
                    13,
                    if active || queued {
                        SEA
                    } else if enabled {
                        GOLD
                    } else {
                        SOFT
                    },
                    1,
                );
                if enabled {
                    self.controls.push((hit, Plan(col)))
                }
            }
        }
    }

    fn draw_research(&mut self, c: &mut Canvas, preview: bool) {
        let p = &self.game.players[self.me];
        let host = self.research_host();
        let building = self.council;
        let missing = host.is_none() && !preview;
        c.text(338, 174, label(building), 26, PAPER, 2);
        let age = AGES[building.min_age() as usize - 1];
        let info = if missing || preview {
            format!(
                "Age {age} building   /   {}",
                price(player_cost(self.me, building))
            )
        } else {
            format!(
                "{} built   /   {} orders in queue",
                self.built(building).count(),
                self.game.entities[host.unwrap() as usize].queue.len()
            )
        };
        c.text(
            1195 - Canvas::width(&info, 16, 1),
            173,
            &info,
            16,
            if missing { GOLD } else { SOFT },
            1,
        );
        let indices = self.research_indices();
        let rows = indices.len().div_ceil(2);
        let rh = if rows <= 2 { 147 } else { 110 };
        for (i, &idx) in indices.iter().enumerate() {
            let tech = RESEARCH[idx];
            let x = 339 + (i % 2) as i32 * 434;
            let y = 194 + (i / 2) as i32 * rh;
            let hit = (x, y, 422, rh - 9);
            let active = !preview && p.researched[idx];
            let queued = !preview
                && self
                    .built(building)
                    .any(|e| e.queue.iter().any(|j| j.tech == Some(idx)));
            let reason = if preview {
                None
            } else if active {
                Some("Researched")
            } else if queued {
                Some("Queued")
            } else if p.age < tech.age {
                Some("Advance first")
            } else if missing {
                Some("Build first")
            } else {
                self.game.can_research(host.unwrap(), idx).err()
            };
            let enabled = !preview && reason.is_none();
            let hover = inside(hit, self.pos);
            tab(c, hit, hover, active, false);
            if enabled {
                c.border(hit, if hover { PAPER } else { BRASS })
            }
            let emblem_id = sprite(self.me, emblem(tech.effect));
            specimen(c, emblem_id, (x + 8, y + 9, 57, rh - 27));
            let line_y = y + (rh - 110) / 2;
            c.text(
                x + 76,
                line_y + 25,
                tech.name,
                fit(tech.name, 19, 245, 1),
                PAPER,
                1,
            );
            let badge = format!("Age {}", AGES[tech.age as usize - 1]);
            c.text(x + 344, line_y + 24, &badge, 14, SOFT, 1);
            c.text(
                x + 76,
                line_y + 47,
                tech.desc,
                fit(tech.desc, 15, 332, 0),
                SOFT,
                0,
            );
            let cost = format!("{}   /   {}s", price(tech.cost), tech.ticks.div_ceil(10));
            c.text(
                x + 76,
                line_y + 69,
                &cost,
                15,
                if enabled { PAPER } else { SOFT },
                0,
            );
            let status = if active || queued {
                reason.unwrap().into()
            } else if let Some(parent) = tech.requires.filter(|&j| preview || !p.researched[j]) {
                format!("Requires {}", RESEARCH[parent].name)
            } else if preview {
                tech.path
                    .map(|(clan, side)| {
                        format!("From {}", PATHS[clan][tech.age as usize - 2][side].name)
                    })
                    .unwrap_or_default()
            } else if let Some(msg) = reason {
                msg.into()
            } else {
                format!("{}   RESEARCH", i + 1)
            };
            c.text(
                x + 76,
                line_y + 90,
                &status,
                fit(&status, 13, 332, 1),
                if active || queued {
                    SEA
                } else if enabled {
                    GOLD
                } else {
                    SOFT
                },
                1,
            );
            if !preview && !active && !queued {
                self.controls.push((hit, Study(idx)))
            }
        }
        if rows <= 2 {
            let y = 194 + rows as i32 * rh + 23;
            let rect = (339, y, 856, 610 - y);
            c.rect(rect, MIDNIGHT);
            c.border(rect, BORDER);
            specimen(c, sprite(self.me, building), (368, y + 8, 170, rect.3 - 16));
            let center = y + rect.3 / 2;
            let line = match building {
                Mill => "Build by your farms or hunting grounds.",
                Mine => "Place by a gold or stone deposit.",
                Lumber => "Build near woodland to improve gathering.",
                Barracks => "Spears counter riders. Age II adds armored Guards.",
                Range => "Archers beat spears. Age III adds anti-armor Crossbows.",
                Stable => "Riders hunt archers and exposed siege.",
                Workshop => "Age II adds siege engines and close-range Rams.",
                University => "Choose how to reinforce your late army.",
                Market => "Send traders to a trade post or an allied market.",
                _ => "Train units and develop new technologies.",
            };
            c.text(565, center - 9, line, fit(line, 19, 610, 1), PAPER, 1);
            let hint = match building {
                Mill | Lumber | Mine => "Select the building to also improve its local tools.",
                Market | University => "Villager   /   Trade & tech",
                _ => "Villager   /   Military",
            };
            c.text(565, center + 24, hint, 16, GOLD, 0);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn preview_and_live_trees_expose_matching_path_technologies() {
        let mut app = App::new();
        for clan in 0..NAMES.len() {
            app.me = clan;
            for preview in [true, false] {
                app.back = if preview { Page::Home } else { Page::Play };
                app.game.players[clan].choices = [Some(0), Some(1), Some(1)];
                let mut exposed = vec![false; RESEARCH.len()];
                for building in CATEGORIES {
                    app.council = building;
                    let cards = app.research_indices();
                    assert!(cards.len() <= 8, "too many cards for {building:?}");
                    for idx in cards {
                        assert_eq!(RESEARCH[idx].building, building);
                        assert!(!exposed[idx]);
                        exposed[idx] = true;
                    }
                }
                for (idx, t) in RESEARCH.iter().enumerate() {
                    let expected = match t.path {
                        None => true,
                        Some((p, side)) => p == clan && (preview || side == usize::from(t.age > 2)),
                    };
                    assert_eq!(exposed[idx], expected, "clan {clan} tech {idx}");
                }
            }
        }
    }
}
