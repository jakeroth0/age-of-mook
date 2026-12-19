use super::*;

fn advance(g: &mut Game, n: usize) {
    for _ in 0..n {
        g.step()
    }
}
fn first(g: &Game, p: usize, k: Kind) -> usize {
    g.entities
        .iter()
        .position(|e| e.kind == k && e.p == p && e.hp > 0)
        .unwrap()
}
fn bank(g: &mut Game, p: usize) {
    let a = &mut g.players[p];
    a.food = 4000;
    a.wood = 4000;
    a.gold = 4000;
}

#[test]
fn initial_towns_and_passive_gathering() {
    for p in 0..6 {
        let mut g = Game::new(p, 0);
        let s = &g.players[p];
        assert_eq!(
            (s.food, s.wood, s.gold, s.pop, s.cap, s.age),
            (160, 210, 80, 6, 14, 1)
        );
        assert_eq!(
            g.entities
                .iter()
                .filter(|u| u.p == p && matches!(u.action, Action::Gather(_)))
                .count(),
            4
        );
        advance(&mut g, 50);
        assert!(g.players[p].food > 160 && g.players[p].wood > 210 && g.players[p].gold > 80);
        assert!(g.order(&[u32::MAX], 10., 20., None, false).is_err());
        assert!(g
            .order(&[first(&g, p, Scout) as u32], f32::NAN, 20., None, false)
            .is_err());
        assert!(g
            .train(first(&g, (p + 1) % 6, Keep) as u32, Worker)
            .is_err());
    }
}
#[test]
fn villager_construction_and_station_technology() {
    let mut g = Game::new(4, 3);
    bank(&mut g, 4);
    let tree = g
        .entities
        .iter()
        .position(|e| e.kind == Food && e.dist2(14.5, 14.5) < 49.)
        .unwrap();
    let (x, y) = (g.entities[tree].x, g.entities[tree].y);
    let w = first(&g, 4, Worker);
    g.build(&[w as u32], Mill, x, y).unwrap();
    let mill = first(&g, 4, Mill);
    assert!(g.entities[mill].dist2(x, y) > 1.);
    assert!(g.upgrade(mill as u32).is_err());
    advance(&mut g, 150);
    assert_eq!(g.players[4].cap, 22);
    assert_eq!(g.entities[mill].progress, 1.);
    assert_eq!(g.entities[w].action, Action::Gather(tree as u32));
    g.upgrade(mill as u32).unwrap();
    advance(&mut g, 120);
    assert!(g.entities[mill].upgraded);
    assert!(g.upgrade(mill as u32).is_err());
    g.hurt(mill, 1000);
    assert_eq!(g.players[4].cap, 14);
}
#[test]
fn two_production_buildings_only_train_their_own_type() {
    let mut g = Game::new(0, 3);
    bank(&mut g, 0);
    let worker = first(&g, 0, Worker) as u32;
    let ids = [worker, worker + 1];
    g.build(&ids, Barracks, 19.5, 13.5).unwrap();
    advance(&mut g, 120);
    g.build(&ids, Barracks, 10.5, 21.5).unwrap();
    advance(&mut g, 120);
    let bases = g
        .entities
        .iter()
        .filter(|e| e.p == 0 && e.kind == Barracks)
        .map(|e| e.id)
        .collect::<Vec<_>>();
    assert_eq!(bases.len(), 2);
    for &b in &bases {
        assert!(g.train(b, Archer).is_err());
        g.train(b, Spear).unwrap();
    }
    assert_eq!(g.players[0].reserved, 2);
    advance(&mut g, 55);
    assert_eq!(g.players[0].pop, 8);
    assert_eq!(g.players[0].reserved, 0);
}
#[test]
fn school_production_respects_reservations_tuning_and_ages() {
    let mut g = Game::new(0, 3);
    bank(&mut g, 0);
    let ids = g
        .entities
        .iter()
        .filter(|e| e.p == 0 && e.kind == Worker)
        .map(|e| e.id)
        .collect::<Vec<_>>();
    g.stop(&ids).unwrap();
    let tc = first(&g, 0, Keep) as u32;
    let s = g.spawn(0, School, 10., 6.);
    assert!(g.train(s as u32, Rider).is_err());
    assert!(g.train(s as u32, Siege).is_err());
    g.age_up().unwrap();
    assert!(g.age_up().is_err());
    advance(&mut g, 180);
    assert_eq!(g.players[0].age, 2);
    g.train(s as u32, Rider).unwrap();
    assert_eq!(g.entities[s].auto_left, 650);
    g.train(s as u32, Rider).unwrap();
    g.age_up().unwrap();
    advance(&mut g, 300);
    assert_eq!(g.entities[s].auto_left, 650);
    g.train(s as u32, Siege).unwrap();
    assert_eq!(g.entities[s].auto_left, 950);
    let p = &mut g.players[0];
    p.cap = p.pop + 1;
    let gold = p.gold;
    let food = p.food;
    g.train(tc, Worker).unwrap();
    g.entities[s].auto_left = 1;
    g.step();
    assert_eq!(g.entities[s].auto_left, 1);
    g.cancel(tc).unwrap();
    assert_eq!(g.players[0].food, food);
    g.step();
    assert!(g.entities.iter().any(|e| e.p == 0 && e.kind == Siege));
    assert_eq!(g.players[0].gold, gold);
}
#[test]
fn relic_follows_carrier_to_storage_and_drops_on_destruction() {
    let mut g = Game::new(4, 3);
    let home = g.spawn(4, Monastery, 19., 13.);
    let monk = g.spawn(4, Monk, 21., 13.);
    let can = g.spawn(NEUTRAL, Relic, 23., 13.);
    g.order(&[monk as u32], 23., 13., Some(can as u32), false)
        .unwrap();
    advance(&mut g, 30);
    assert_eq!(g.entities[home].stored, 1);
    assert_eq!(g.players[4].relics, 1);
    let all = g
        .entities
        .iter()
        .filter(|e| e.p == 4 && e.kind == Worker)
        .map(|e| e.id)
        .collect::<Vec<_>>();
    g.stop(&all).unwrap();
    let gold = g.players[4].gold;
    advance(&mut g, 30);
    assert_eq!(g.players[4].gold, gold + 3);
    g.hurt(home, 5000);
    assert_eq!(g.players[4].relics, 0);
    assert_eq!(
        g.entities
            .iter()
            .filter(|e| e.kind == Relic && e.hp > 0)
            .count(),
        6
    );
}
#[test]
fn allied_market_trade_repeats_and_ends_with_market_loss() {
    let mut g = Game::new(0, 1);
    let ids = g
        .entities
        .iter()
        .filter(|e| e.p == 0 && e.kind == Worker)
        .map(|e| e.id)
        .collect::<Vec<_>>();
    g.stop(&ids).unwrap();
    let home = g.spawn(0, Market, 30., 30.);
    let trader = g.spawn(0, Trader, 30., 32.);
    let away = g.spawn(1, Market, 30., 50.);
    assert!(g
        .order(&[trader as u32], 30., 30., Some(home as u32), false)
        .is_err());
    g.order(&[trader as u32], 30., 50., Some(away as u32), false)
        .unwrap();
    advance(&mut g, 230);
    assert!(g.players[0].gold >= 96);
    g.hurt(away, 5000);
    g.step();
    assert_eq!(g.entities[trader].action, Action::Idle);
}
#[test]
fn allied_safety_and_shared_victory() {
    let mut g = Game::new(0, 1);
    let a = g.spawn(0, Archer, 40., 40.);
    let b = g.spawn(1, Archer, 42., 40.);
    let t = g.spawn(3, Archer, 43., 40.);
    assert!(g
        .order(&[a as u32], 42., 40., Some(b as u32), false)
        .is_err());
    g.power(42., 40.).unwrap();
    assert_eq!(g.entities[b].hp, 60);
    assert_eq!(g.entities[t].hp, 14);
    assert_eq!(g.entities[t].stun, 15);
    assert!(g.power(42., 40.).is_err());
    for p in [0, 3, 4] {
        g.hurt(g.players[p].keep, 10000);
        g.step();
        assert!(g.players[p].dead);
        assert_eq!(g.winner, None);
    }
    g.hurt(g.players[5].keep, 10000);
    g.step();
    assert_eq!(g.players[g.winner.unwrap()].team, g.players[0].team);
}
#[test]
fn dev_mode_rescales_live_damage_and_training_progress() {
    let mut g = Game::new(5, 3);
    let s = first(&g, 5, Scout);
    let k = g.players[5].keep;
    g.entities[s].hp = 34;
    g.train(k as u32, Worker).unwrap();
    advance(&mut g, 10);
    g.set_tuning([200, 150, 200, 50, 150, 50, 200, 50]);
    assert_eq!((g.entities[s].hp, g.entities[s].max_hp), (68, 170));
    assert_eq!(g.entities[k].queue[0].left, 20);
    advance(&mut g, 20);
    assert_eq!(g.players[5].pop, 7);
    let (x, y) = (g.entities[s].x, g.entities[s].y);
    g.power(x, y).unwrap();
    assert_eq!(g.entities[s].hp, 128);
    g.set_tuning([100; 8]);
    assert_eq!(g.entities[s].hp, 64);
}
#[test]
fn counters_across_every_available_clan_pair() {
    for age in 1..=3 {
        for (strong, weak) in [
            (Spear, Rider),
            (Archer, Spear),
            (Rider, Archer),
            (Rider, Siege),
        ] {
            if weak == Siege && age == 1 {
                continue;
            }
            for p in 0..6 {
                for q in 0..6 {
                    if p == q {
                        continue;
                    }
                    let mut g = Game::new(p, 0);
                    g.players[p].age = age;
                    g.players[q].age = age;
                    let a = g.spawn(p, strong, 30., 37.);
                    let b = g.spawn(q, weak, if weak == Siege { 38. } else { 36. }, 37.);
                    g.order_for(p, &[a as u32], 36., 37., Some(b as u32), false)
                        .unwrap();
                    g.order_for(q, &[b as u32], 30., 37., Some(a as u32), false)
                        .unwrap();
                    for _ in 0..120 {
                        if g.entities[a].hp == 0 || g.entities[b].hp == 0 {
                            break;
                        }
                        g.step();
                    }
                    assert_eq!(
                        g.entities[b].hp, 0,
                        "{p} {strong:?} vs {q} {weak:?} in age {age}"
                    );
                }
            }
        }
    }
}
#[test]
fn six_full_armies() {
    let mut g = Game::new(0, 0);
    for p in 0..6 {
        let tc = g.players[p].keep;
        let (x, y) = (g.entities[tc].x, g.entities[tc].y);
        let mut ids = vec![];
        for _ in 0..24 {
            g.spawn(p, House, x - 3., y - 3.);
        }
        g.housing(p);
        while g.players[p].pop < 200 {
            let n = g.players[p].pop;
            let u = g.spawn(
                p,
                [Spear, Rider, Archer, Siege][n % 4],
                x + (n % 14) as f32 - 7.,
                y + (n / 14) as f32 - 7.,
            );
            ids.push(u as u32);
        }
        assert_eq!(g.players[p].cap, 200);
        assert!(g.train_for(p, tc as u32, Worker).is_err());
        g.order_for(p, &ids, 40., 40., None, true).unwrap();
    }
    assert_eq!(g.players.iter().map(|p| p.pop).sum::<usize>(), 1200);
    let mut samples = vec![];
    for _ in 0..240 {
        let start = std::time::Instant::now();
        g.step();
        samples.push(start.elapsed().as_secs_f64() * 1000.);
    }
    samples.sort_by(f64::total_cmp);
    eprintln!("1200 starting units, {} survivors after 240 steps. Mean {:.3} ms, p95 {:.3} ms, max {:.3} ms",g.players.iter().map(|p|p.pop).sum::<usize>(),samples.iter().sum::<f64>()/240.,samples[227],samples[239]);
    assert!(g.players.iter().map(|p| p.pop).sum::<usize>() < 1200);
    for (p, s) in g.players.iter().enumerate() {
        assert_eq!(
            s.pop,
            g.entities
                .iter()
                .filter(|e| e.p == p && e.kind.unit() && e.hp > 0)
                .count()
        );
        assert!(s.pop <= LIMIT);
    }
}

#[test]
fn per_unit_modifiers_stack_and_preserve_health_and_queue_progress() {
    let mut g = Game::new(3, 3);
    assert_eq!(g.units, [[100; 5]; 8]);
    let keep = g.players[3].keep;
    let worker = first(&g, 3, Worker);
    let scout = first(&g, 3, Scout);
    g.entities[worker].hp = 18;
    g.train(keep as u32, Worker).unwrap();
    advance(&mut g, 10);
    g.set_tuning([100, 100, 200, 100, 100, 200, 100, 100]);
    let mut units = g.units;
    units[Worker as usize] = [100, 100, 150, 100, 50];
    g.set_units(units);
    let job = &g.entities[keep].queue[0];
    assert_eq!((job.left, job.total), (40, 50));
    assert_eq!(
        (g.entities[worker].hp, g.entities[worker].max_hp),
        (54, 135)
    );
    assert_eq!(g.entities[scout].max_hp, 170);
    assert_eq!(g.entities[first(&g, 0, Worker)].max_hp, 135);
    advance(&mut g, 40);
    let trained = g
        .entities
        .iter()
        .rev()
        .find(|e| e.p == 3 && e.kind == Worker)
        .unwrap();
    assert_eq!((trained.hp, trained.max_hp), (135, 135));
    g.set_units([[100; 5]; 8]);
    g.set_tuning([100; 8]);
    assert_eq!((g.entities[worker].hp, g.entities[worker].max_hp), (18, 45));
}
#[test]
fn unit_speed_hits_and_reloads_use_the_combined_multipliers() {
    let mut g = Game::new(4, 3);
    let a = g.spawn(4, Archer, 40., 40.);
    let b = g.spawn(1, Scout, 44., 40.);
    let runner = g.spawn(4, Archer, 33., 47.);
    let mut units = g.units;
    units[Archer as usize] = [200, 200, 100, 50, 100];
    g.set_units(units);
    g.set_tuning([150, 150, 100, 150, 100, 100, 100, 100]);
    g.order(&[a as u32], 44., 40., Some(b as u32), false)
        .unwrap();
    g.order(&[runner as u32], 46., 47., None, false).unwrap();
    g.step();
    // Husky's 25% projectile bonus still applies on top of both tuning layers.
    assert_eq!(g.entities[b].max_hp - g.entities[b].hp, 34);
    assert_eq!(g.entities[a].delay, 9);
    assert!((g.entities[runner].x - 33.75).abs() < 0.001);
    advance(&mut g, 3);
    units[Archer as usize][3] = 100;
    g.set_units(units);
    assert_eq!(g.entities[a].delay, 12);
}
#[test]
fn unit_clamps_leave_buildings_untouched_and_survive_salmon_evolution() {
    let mut g = Game::new(3, 3);
    bank(&mut g, 3);
    let mut units = g.units;
    units[Rider as usize] = [0, 1, 999, 300, 0];
    g.set_units(units);
    assert_eq!(g.units[Rider as usize], [25, 25, 250, 250, 25]);
    let rider = g.spawn(3, Rider, 11., 11.);
    assert_eq!(g.entities[rider].max_hp, 330);
    g.entities[rider].hp -= 15;
    g.age_up().unwrap();
    advance(&mut g, 180);
    assert_eq!((g.entities[rider].hp, g.entities[rider].max_hp), (365, 380));
    assert_eq!(g.entities[g.players[3].keep].max_hp, 1550);
    let new_rider = g.spawn(3, Rider, 19., 12.);
    assert_eq!(g.entities[new_rider].hp, 380);
}

#[test]
fn volleys_record_one_fixed_landing_per_shot_and_never_delay_damage() {
    let mut game = Game::new(0, 3);
    let bow = game.spawn(0, Archer, 37., 40.);
    let victim = game.spawn(3, Worker, 41., 40.);
    game.order(&[bow as u32], 41., 40., Some(victim as u32), false)
        .unwrap();
    game.step();
    assert_eq!(game.entities[victim].hp, 36);
    assert_eq!(game.strikes.len(), 1);
    game.entities[victim].x = 50.;
    advance(&mut game, 5);
    let fx = game.strikes.front().unwrap();
    assert_eq!((fx.from, fx.to), ((37., 40.), (41., 40.)));
    assert_eq!((fx.tick, fx.weapon, fx.victim), (1, Archer, Worker));
    game.hurt(bow, 999);
    advance(&mut game, 10);
    assert!(game.strikes.is_empty());
    assert_eq!(game.entities[victim].hp, 36);
}

#[test]
fn splash_and_power_effects_are_single_events_and_expire() {
    let mut game = Game::new(0, 3);
    game.players[0].age = 3;
    let cannon = game.spawn(0, Siege, 35., 40.);
    let victim = game.spawn(3, Worker, 43., 40.);
    let side = game.spawn(3, Worker, 44., 40.);
    game.order(&[cannon as u32], 43., 40., Some(victim as u32), false)
        .unwrap();
    game.step();
    assert_eq!(game.strikes.len(), 1);
    let fx = game.strikes.front().unwrap();
    assert!(fx.lethal && !fx.catapult);
    assert_eq!(game.entities[victim].hp, 0);
    assert!(game.entities[side].hp < 45);
    game.power(41., 40.).unwrap();
    assert!(game.power(20., 20.).is_err());
    assert_eq!(game.casts[0].unwrap().at, (41., 40.));
    assert_eq!(game.casts[0].unwrap().radius, 4.5);
    advance(&mut game, FX_TICKS as usize);
    assert!(game.casts.iter().all(Option::is_none));
    assert!(game.strikes.is_empty());
}

#[test]
fn gather_ticks_do_not_fire_attack_events() {
    let mut g = Game::new(0, 3);
    advance(&mut g, 70);
    assert!(g.entities.iter().any(|e| e.working() && e.hit == g.tick));
    assert!(g.strikes.is_empty());
}
