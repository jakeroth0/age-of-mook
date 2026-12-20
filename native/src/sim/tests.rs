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
    for p in 0..CLANS {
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
            .train(first(&g, (p + 1) % SEATS, Keep) as u32, Worker)
            .is_err());
    }
}

#[test]
fn seven_clans_share_six_spawns_and_keep_team_sizes() {
    for human in 0..CLANS {
        for (mode, size) in [1, 3, 2, 1].into_iter().enumerate() {
            let g = Game::new(human, mode);
            let live: Vec<_> = g.players.iter().filter(|q| !q.dead).collect();
            assert_eq!(live.len(), if mode == 3 { 2 } else { SEATS });
            assert_eq!(
                g.entities.iter().filter(|e| e.kind == Keep).count(),
                live.len()
            );
            assert_eq!(g.human, human);
            assert!(!g.players[human].dead);
            assert_eq!(g.players[DAVIS].dead, human != DAVIS);
            for (p, owner) in g.players.iter().enumerate() {
                if owner.dead {
                    assert!(g.entities.iter().all(|e| e.p != p));
                    continue;
                }
                assert_eq!(g.entities[owner.keep].p, p);
                assert_eq!(live.iter().filter(|q| q.team == owner.team).count(), size);
            }
            if human == DAVIS {
                assert!(g.players[0].dead && !g.players[3].dead);
                assert_eq!(
                    g.entities[g.players[DAVIS].keep].x,
                    if mode == 3 { 14.5 } else { 12.5 }
                );
            }
        }
    }
    let mut g = Game::new(usize::MAX, 0);
    assert_eq!(g.human, 0);
    for id in [NEUTRAL, usize::MAX] {
        assert!(g.power_for(id, 10., 10.).is_err());
        assert!(g.order_for(id, &[0], 10., 10., None, false).is_err());
        assert!(!g.point_in_sight(id, 10., 10.));
    }
}

#[test]
fn davis_archer_opens_at_extended_range_but_crossbow_does_not() {
    let mut g = Game::new(DAVIS, 3);
    let archer = g.spawn(DAVIS, Archer, 40., 40.);
    let crossbow = g.spawn_specialist(DAVIS, Variant::Crossbow, 40., 40.);
    let victim = g.spawn(3, Rider, 46.5, 40.);
    let hp = g.entities[victim].hp;
    assert!(g.point_in_sight(DAVIS, 46.5, 40.));
    g.order(
        &[archer as u32, crossbow as u32],
        46.5,
        40.,
        Some(victim as u32),
        false,
    )
    .unwrap();
    g.combat(crossbow);
    assert_eq!(g.entities[victim].hp, hp);
    g.combat(archer);
    assert!(g.entities[victim].hp < hp);
    assert_eq!(g.players[DAVIS].deeds, 0);
}

#[test]
fn fore_volley_respects_radius_allies_neutrals_and_worker_scaling() {
    let mut g = Game::new(DAVIS, 1);
    let edge = g.spawn(3, Rider, 45.5, 40.);
    let worker = g.spawn(4, Worker, 43., 40.);
    let outside = g.spawn(3, Rider, 45.51, 40.);
    let ally = g.spawn(1, Spear, 42., 40.);
    let own = g.spawn(DAVIS, Archer, 41., 40.);
    let tree = g.spawn(NEUTRAL, Wood, 41., 41.);
    g.power(40., 40.).unwrap();
    assert_eq!(g.casts[DAVIS].unwrap().radius, 5.5);
    assert_eq!(g.players[DAVIS].cooldown, 480);
    assert!(g.power(40., 40.).is_err());
    for (id, loss) in [
        (edge, 43),
        (worker, 24),
        (outside, 0),
        (ally, 0),
        (own, 0),
        (tree, 0),
    ] {
        let e = &g.entities[id];
        assert_eq!(e.max_hp - e.hp, loss);
        assert_eq!(e.stun, 0);
    }
    assert_eq!(g.players[DAVIS].deeds, 2);
    g.step();
    assert_eq!(g.players[DAVIS].cooldown, 479);
}

#[test]
fn davis_can_win_by_objectives_and_lose_by_elimination() {
    let mut g = Game::new(DAVIS, 0);
    g.objectives = true;
    g.players[DAVIS].relics = 3;
    g.relic_ticks[DAVIS] = HOLD_TICKS - 2;
    g.step();
    assert_eq!(g.countdowns(), [(DAVIS, Relic, 1)]);
    g.step();
    assert_eq!(g.winner, Some(DAVIS));

    let mut g = Game::new(DAVIS, 3);
    g.hurt(g.players[DAVIS].keep, i32::MAX);
    g.step();
    assert_eq!(g.winner, Some(3));
    assert!(g.players[DAVIS].dead);
}
#[test]
fn burd_oil_pays_only_after_five_full_seconds_in_age_two() {
    let mut g = Game::new(1, 3);
    bank(&mut g, 1);
    let miners: Vec<_> = g
        .entities
        .iter()
        .filter(|e| e.p == 1 && e.kind == Worker)
        .map(|e| e.id)
        .collect();
    g.stop(&miners).unwrap();
    advance(&mut g, 57);
    assert_eq!(g.players[1].gold, 4000);
    g.choose_age(0).unwrap(); // Tide Stables has no other gold income.
    advance(&mut g, 180);
    assert_eq!(g.players[1].age, 2);
    let gold = g.players[1].gold;
    advance(&mut g, 49);
    assert_eq!(g.players[1].gold, gold);
    g.step();
    assert_eq!(g.players[1].gold, gold + 1);
    advance(&mut g, 100);
    assert_eq!(g.players[1].gold, gold + 3);
}

#[test]
fn josh_gardens_start_independently_when_construction_finishes() {
    let mut g = Game::new(5, 3);
    let workers: Vec<_> = g
        .entities
        .iter()
        .filter(|e| e.p == 5 && e.kind == Worker)
        .map(|e| e.id)
        .collect();
    g.stop(&workers).unwrap();
    let food = g.players[5].food;
    // Josh's 25% faster builders take 44 ticks per house. Stagger them by 7.
    for (i, x) in [12.5, 15.5].into_iter().enumerate() {
        let builder = &mut g.entities[workers[i] as usize];
        builder.x = x;
        builder.y = 20.5;
        g.build(&[workers[i]], House, x, 19.5).unwrap();
        advance(&mut g, 7);
    }
    advance(&mut g, 49); // Both are complete, but the first is only 19 ticks old.
    assert_eq!(g.players[5].food, food);
    g.step();
    assert_eq!(g.players[5].food, food + 1);
    advance(&mut g, 6);
    assert_eq!(g.players[5].food, food + 1);
    g.step();
    assert_eq!(g.players[5].food, food + 2);
    let first_house = first(&g, 5, House);
    g.hurt(first_house, 1000);
    advance(&mut g, 40);
    assert_eq!(g.players[5].food, food + 4);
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
            for p in 0..CLANS {
                for q in 0..CLANS {
                    if p == q {
                        continue;
                    }
                    if (p == DAVIS && q == 0) || (q == DAVIS && p == 0) {
                        continue;
                    }
                    let mut g = Game::new(if q == DAVIS { q } else { p }, 0);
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

#[test]
fn quarry_hunt_and_renewable_plot_have_distinct_yields() {
    let mut g = Game::new(4, 3);
    let workers: Vec<_> = g
        .entities
        .iter()
        .filter(|e| e.p == 4 && e.kind == Worker)
        .map(|e| e.id)
        .collect();
    g.stop(&workers).unwrap();
    let worker = workers[0];
    let quarry = first(&g, NEUTRAL, Stone);
    let deer = first(&g, NEUTRAL, Deer);
    let (x, y) = (g.entities[quarry].x, g.entities[quarry].y);
    g.entities[worker as usize].x = x;
    g.entities[worker as usize].y = y - 1.;
    g.order(&[worker], x, y, Some(quarry as u32), false)
        .unwrap();
    advance(&mut g, 100);
    assert_eq!(g.players[4].stone, 14);
    assert_eq!(g.entities[quarry].hp, 1186);
    let (x, y) = (g.entities[deer].x, g.entities[deer].y);
    g.entities[worker as usize].x = x;
    g.entities[worker as usize].y = y - 1.;
    g.order(&[worker], x, y, Some(deer as u32), false).unwrap();
    advance(&mut g, 10);
    assert!(!g.entities[deer].hunted);
    advance(&mut g, 1);
    assert!(g.entities[deer].hunted);
    advance(&mut g, 100);
    assert_eq!(g.players[4].food, 185);
    assert_eq!(g.entities[deer].hp, 325);
    g.entities[worker as usize].x = 15.5;
    g.entities[worker as usize].y = 19.5;
    g.build(&[worker], Farm, 15.5, 20.5).unwrap();
    let farm = first(&g, 4, Farm);
    advance(&mut g, 65);
    assert_eq!(g.players[4].wood, 145);
    assert_eq!(
        g.entities[worker as usize].action,
        Action::Gather(farm as u32)
    );
    assert!(g
        .order(&[workers[1]], 15.5, 20.5, Some(farm as u32), false)
        .is_err());
    advance(&mut g, 100);
    assert_eq!(g.players[4].food, 202);
    assert_eq!(g.entities[farm].hp, g.entities[farm].max_hp);
}

#[test]
fn garrison_limits_reserves_protects_and_restores_workers() {
    let mut g = Game::new(0, 3);
    let tc = g.players[0].keep;
    for i in 0..3 {
        g.spawn(0, Worker, 12.5 + i as f32, 18.5);
    }
    let workers: Vec<_> = g
        .entities
        .iter()
        .filter(|e| e.p == 0 && e.kind == Worker)
        .map(|e| e.id)
        .collect();
    let initial = g.players[0].pop;
    let gather = g.entities[workers[0] as usize].action;
    g.order(&workers, 14.5, 14.5, Some(tc as u32), false)
        .unwrap();
    assert_eq!(g.entities[workers[7] as usize].action, Action::Idle);
    advance(&mut g, 60);
    assert_eq!(g.entities[tc].garrison, 7);
    assert_eq!(g.players[0].pop, initial);
    assert_eq!(g.entities.iter().filter(|e| e.sheltered).count(), 7);
    assert!(g.order(&workers[..7], 30., 30., None, false).is_err());
    let w = workers[0] as usize;
    g.power_for(3, 14.5, 14.5).unwrap();
    assert_eq!(g.entities[w].hp, 45);
    let raider = g.spawn(3, Spear, 14.5, 20.);
    advance(&mut g, 1);
    assert_eq!(g.entities[raider].hp, 92 - 13 - 2 * 7);
    g.unload(tc as u32).unwrap();
    assert_eq!(g.entities[w].action, gather);
    assert_eq!(g.entities[tc].garrison, 0);
    assert!(g.entities.iter().all(|e| !e.sheltered));
    assert_eq!(g.players[0].pop, initial);
    g.order(&workers, 14.5, 14.5, Some(tc as u32), false)
        .unwrap();
    advance(&mut g, 40);
    g.hurt(tc, 100000);
    advance(&mut g, 1);
    assert_eq!(g.players[0].pop, 0);
    assert!(g.players[0].dead);
}

#[test]
fn wall_drag_spends_once_and_gates_admit_only_the_team() {
    let mut g = Game::new(0, 3);
    let w = first(&g, 0, Worker) as u32;
    g.entities[w as usize].x = 11.5;
    g.entities[w as usize].y = 19.5;
    let start = g.players[0].wood;
    assert!(g.wall_line(&[w], Palisade, 13., 14., 16., 14.).is_err());
    assert_eq!(g.players[0].wood, start);
    assert!(g.wall_line(&[w], Wall, 11., 20., 17., 20.).is_err());
    g.wall_line(&[w], Palisade, 11., 20., 17., 20.).unwrap();
    assert_eq!(g.players[0].wood, start - 7 * 8);
    advance(&mut g, 250);
    assert_eq!(
        g.entities
            .iter()
            .filter(|e| e.kind == Palisade && e.progress >= 1.)
            .count(),
        7
    );
    let near = (14.5, 18.5);
    let far = (14.5, 23.5);
    assert!(!g.barriers.clear(0, near, far, false));
    g.build(&[w], Gate, 14., 20.).unwrap();
    assert!(!g.barriers.clear(0, near, far, false));
    advance(&mut g, 100);
    assert!(g.barriers.clear(0, near, far, false));
    assert!(!g.barriers.clear(3, near, far, false));
    let gate = first(&g, 0, Gate);
    g.hurt(gate, 999);
    assert!(g.barriers.clear(3, near, far, false));
    g.players[0].age = 2;
    g.players[0].stone = 11;
    assert!(g.build(&[w], Wall, 14., 20.).is_err());
    assert_eq!(g.players[0].stone, 11);
    g.players[0].stone = 12;
    g.build(&[w], Wall, 14., 20.).unwrap();
    assert_eq!(g.players[0].stone, 0);
    assert!(!g.barriers.clear(0, near, far, false));
}

#[test]
fn paths_lock_one_per_age_and_technology_requires_the_previous_tier() {
    let mut g = Game::new(1, 3);
    bank(&mut g, 1);
    let tc = g.players[1].keep as u32;
    let stable = g.spawn(1, Stable, 19.5, 19.5) as u32;
    let other = g.spawn(1, Stable, 19.5, 29.5) as u32;
    assert!(g.research(stable, 2).is_err());
    assert!(g.choose_age(2).is_err());
    g.choose_age(1).unwrap();
    assert!(g.choose_age(0).is_err());
    g.cancel(tc).unwrap();
    assert_eq!(g.players[1].choices, [None; 3]);
    assert_eq!(g.players[1].food, 4000);
    g.choose_age(0).unwrap();
    advance(&mut g, 180);
    assert_eq!(g.players[1].bonuses.damage(Rider), 3.);
    assert!(g.research(tc, 2).is_err());
    g.research(stable, 2).unwrap();
    assert!(g.research(other, 2).is_err());
    g.cancel(stable).unwrap();
    assert!(!g.players[1].researched[2]);
    g.choose_age(0).unwrap();
    advance(&mut g, 300);
    assert!(g.research(stable, 5).is_err());
    g.research(other, 2).unwrap();
    advance(&mut g, 150);
    assert!(g.players[1].researched[2]);
    assert_eq!(g.players[1].bonuses.damage(Rider), 6.);
    assert_eq!(g.players[1].bonuses.resistance(Spear, Rider), 2);
    g.research(stable, 5).unwrap();
    advance(&mut g, 210);
    assert_eq!(g.players[1].bonuses.damage(Rider), 10.);
    g.choose_age(1).unwrap();
    advance(&mut g, 450);
    assert_eq!(g.players[1].age, 4);
    assert_eq!(g.players[1].choices, [Some(0), Some(0), Some(1)]);
    assert!(g.choose_age(0).is_err());
    assert_eq!(g.players[1].bonuses.damage(Archer), 4.);
}

#[test]
fn full_match_bots_can_afford_new_technologies() {
    let mut g = Game::new(0, 3);
    // The human is idle in this test. Keep their TC standing long enough
    // for the bot to reach its late game through normal play.
    g.entities[g.players[0].keep].hp = 1_000_000;
    advance(&mut g, 4500);
    let bot = &g.players[3];
    assert!(
        bot.age >= 3,
        "age {} food {} wood {} gold {} stone {}",
        bot.age,
        bot.food,
        bot.wood,
        bot.gold,
        bot.stone
    );
    assert!(bot.researched.iter().any(|v| *v));
    assert!(bot.choices[0].is_some());
    for k in [Farm, Blacksmith] {
        assert!(
            g.entities
                .iter()
                .any(|e| e.p == 3 && e.kind == k && e.progress >= 1.),
            "missing {k:?}"
        );
    }
}

#[test]
fn each_age_branch_unlocks_only_its_own_research() {
    use crate::paths::RESEARCH;
    let mut coverage = [[[false; 2]; 3]; CLANS];
    for (i, tech) in RESEARCH.iter().enumerate() {
        let Some((p, side)) = tech.path else {
            continue;
        };
        let age_index = tech.age as usize - 2;
        let mut g = Game::new(p, 3);
        bank(&mut g, p);
        let n = g.spawn(p, tech.building, 31., 34.) as u32;
        g.players[p].age = tech.age;
        assert!(g.can_research(n, i).is_err());
        g.players[p].choices[age_index] = Some(1 - side);
        assert!(g.can_research(n, i).is_err());
        let rival = (p + 3) % 6;
        let enemy = g.spawn(rival, tech.building, 35., 36.) as u32;
        g.players[rival].age = tech.age;
        g.players[rival].choices[age_index] = Some(side);
        assert!(g.check_tech(rival, enemy, i).is_err());
        g.players[p].choices[age_index] = Some(side);
        g.research(n, i).unwrap();
        for _ in 0..tech.ticks {
            g.produce(n as usize);
        }
        assert!(g.players[p].researched[i]);
        assert!(g.can_research(n, i).is_err());
        coverage[p][age_index][side] = true;
    }
    assert_eq!(coverage, [[[true; 2]; 3]; CLANS]);
}

#[test]
fn strategic_victories_are_optional_and_count_team_control_continuously() {
    let mut g = Game::new(0, 1);
    let totals = [2, 1];
    for i in 0..2 {
        let tc = g.players[i].keep;
        g.entities[tc].stored = totals[i];
        g.players[i].relics = totals[i];
    }
    advance(&mut g, 10);
    assert!(g.countdowns().is_empty());
    g.objectives = true;
    advance(&mut g, 20);
    assert_eq!(g.countdowns(), vec![(0, Relic, HOLD_TICKS - 20)]);
    g.hurt(g.players[1].keep, 5000);
    assert!(g.countdowns().is_empty());
    g.players[2].relics = 1;
    g.entities[g.players[2].keep].stored = 1;
    // All owners are still vulnerable to ordinary elimination. Only the
    // objective clock is advanced here so bots cannot change the fixture.
    for _ in 1..HOLD_TICKS {
        g.tick_objectives();
    }
    assert!(g.winner.is_none());
    assert_eq!(g.countdowns(), vec![(0, Relic, 1)]);
    g.tick_objectives();
    assert_eq!(g.victory, Some(Relic));
    assert_eq!(g.players[g.winner.unwrap()].team, 0);
}

#[test]
fn monument_requires_age_four_paid_construction_and_a_surviving_building() {
    let mut g = Game::new(0, 1);
    bank(&mut g, 0);
    let w = first(&g, 0, Worker) as u32;
    let site = (11.5, 18.5);
    g.players[0].stone = 250;
    g.players[0].age = 4;
    assert!(g.build(&[w], Monument, site.0, site.1).is_err());
    g.objectives = true;
    g.players[0].age = 3;
    assert!(g.build(&[w], Monument, site.0, site.1).is_err());
    g.players[0].age = 4;
    g.build(&[w], Monument, site.0, site.1).unwrap();
    assert_eq!(
        (g.players[0].stone, g.players[0].wood, g.players[0].gold),
        (0, 3650, 3700)
    );
    g.players[0].stone = 500;
    assert!(g.build(&[w], Monument, 10.5, 20.5).is_err());
    let m = first(&g, 0, Monument);
    advance(&mut g, 20);
    assert!(g.countdowns().is_empty());
    advance(&mut g, 420);
    assert_eq!(g.entities[m].progress, 1.);
    assert_eq!(g.countdowns()[0].1, Monument);
    let allied = g.spawn(1, Monument, 31., 30.);
    g.tick_objectives();
    g.hurt(m, 9999);
    assert_eq!(g.countdowns(), vec![(0, Monument, HOLD_TICKS - 1)]);
    for _ in 1..HOLD_TICKS {
        g.tick_objectives();
    }
    assert_eq!(g.winner, Some(g.entities[allied].p));
    assert_eq!(g.victory, Some(Monument));
}

#[test]
fn attackers_open_a_breach_before_entering_an_enclosed_base() {
    let mut g = Game::new(0, 3);
    for y in 0..80 {
        g.spawn(3, Palisade, 38.5, y as f32 + 0.5);
    }
    let soldier = g.spawn(0, Spear, 22.5, 34.5);
    let target = g.spawn(3, House, 42.5, 34.5);
    g.order(&[soldier as u32], 42.5, 34.5, Some(target as u32), false)
        .unwrap();
    advance(&mut g, 120);
    assert_eq!(g.entities[target].hp, g.entities[target].max_hp);
    assert!(g.entities[soldier].x < 38.);
    advance(&mut g, 270);
    assert!(g.entities[soldier].x > 39.);
    assert!(g.entities.iter().any(|e| e.kind == Palisade && e.hp == 0));
    assert!(g.entities[target].hp < g.entities[target].max_hp);
}
#[test]
fn allied_pathing_detours_through_a_gate_and_enemy_workers_wait() {
    let mut g = Game::new(0, 1);
    for y in 0..80 {
        g.spawn(1, if y == 39 { Gate } else { Wall }, 38.5, y as f32 + 0.5);
    }
    let ally = g.spawn(0, Worker, 34.5, 34.5);
    let enemy = g.spawn(3, Worker, 34.5, 35.5);
    g.order(&[ally as u32], 42.5, 34.5, None, false).unwrap();
    g.order_for(3, &[enemy as u32], 42.5, 35.5, None, false)
        .unwrap();
    advance(&mut g, 100);
    assert!(g.entities[ally].x > 41.);
    assert!(g.entities[enemy].x < 38.);
}

#[test]
fn specialists_validate_costs_training_tuning_and_cancellation() {
    for p in 0..CLANS {
        for v in [Variant::Guard, Variant::Crossbow, Variant::Ram] {
            let mut g = Game::new(p, 3);
            bank(&mut g, p);
            let site = g.spawn(p, v.site(), 31., 34.) as u32;
            assert!(g.specialist(site, v).is_err());
            g.players[p].age = v.min_age();
            assert!(g.specialist(g.players[p].keep as u32, v).is_err());
            g.specialist(site, v).unwrap();
            let me = &g.players[p];
            assert_eq!([4000 - me.food, 4000 - me.wood, 4000 - me.gold], v.cost(p));
            assert_eq!(me.reserved, 1);
            g.cancel(site).unwrap();
            let me = &g.players[p];
            assert_eq!([me.food, me.wood, me.gold], [4000; 3]);
            assert_eq!(me.reserved, 0);
            g.specialist(site, v).unwrap();
            assert_eq!(g.entities[site as usize].queue[0].variant, Some(v));
            let mut units = g.units;
            units[v.base() as usize][4] = 200;
            g.set_units(units);
            assert_eq!(g.entities[site as usize].queue[0].total, v.ticks() * 2);
            for _ in 0..2 * v.ticks() {
                g.produce(site as usize);
            }
            let u = g.entities.last().unwrap();
            assert_eq!((u.kind, u.variant, u.hp), (v.base(), Some(v), v.health()));
            assert_eq!(g.players[p].reserved, 0);
            assert_eq!(g.players[p].pop, 7);
            units[v.base() as usize][2] = 150;
            g.set_units(units);
            assert_eq!(g.entities.last().unwrap().hp, 3 * v.health() / 2);
        }
    }
}
#[test]
fn guards_crossbows_and_rams_have_distinct_combat_rules() {
    let mut g = Game::new(0, 3);
    g.players[0].age = 3;
    let guard = g.spawn_specialist(0, Variant::Guard, 21., 31.);
    let rider = g.spawn(3, Rider, 21.8, 31.);
    let bow = g.spawn_specialist(0, Variant::Crossbow, 36., 41.);
    let target = g.spawn_specialist(3, Variant::Guard, 40., 41.);
    let ram = g.spawn_specialist(0, Variant::Ram, 40., 23.);
    let house = g.spawn(3, House, 41., 23.);
    let innocent = g.spawn(3, Worker, 42., 23.);
    let enemy = g.spawn(3, Archer, 36., 23.);
    assert!(g
        .order(&[ram as u32], 42., 23., Some(innocent as u32), false)
        .is_err());
    for (u, v) in [(guard, rider), (bow, target), (ram, house)] {
        g.order(
            &[u as u32],
            g.entities[v].x,
            g.entities[v].y,
            Some(v as u32),
            false,
        )
        .unwrap();
    }
    g.order_for(3, &[enemy as u32], 40., 23., Some(ram as u32), false)
        .unwrap();
    g.step();
    assert_eq!(g.entities[rider].max_hp - g.entities[rider].hp, 16);
    assert_eq!(g.entities[target].hp, 140 - (15 + 10 - 3));
    assert_eq!(g.entities[house].hp, 340 - 63);
    assert_eq!(g.entities[innocent].hp, 45);
    assert_eq!(g.entities[ram].hp, 320 - (9 - 6));
    assert_eq!(g.entities[ram].delay, 20);
    assert_eq!(g.entities[bow].delay, 14);
}

#[test]
fn town_center_repairs_do_not_use_shelter_slots() {
    let mut g = Game::new(4, 3);
    let tc = g.players[4].keep;
    let worker = first(&g, 4, Worker) as u32;
    assert!(g.repair_tc(&[worker]).is_err());
    g.hurt(tc, 18);
    assert!(g.repair_tc(&[first(&g, 4, Scout) as u32]).is_err());
    g.repair_tc(&[worker]).unwrap();
    advance(&mut g, 60);
    assert_eq!(g.entities[tc].hp, g.entities[tc].max_hp);
    assert_eq!(g.entities[tc].garrison, 0);
    g.order(&[worker], 14.5, 14.5, Some(tc as u32), false)
        .unwrap();
    advance(&mut g, 20);
    g.hurt(tc, 18);
    assert!(g.repair_tc(&[worker]).is_err());
    assert!(g.entities[worker as usize].sheltered);
}

#[test]
fn previews_and_committed_builds_snap_to_identical_quarry_sites() {
    let mut g = Game::new(0, 3);
    let worker = first(&g, 0, Worker);
    let stone = &g.entities[first(&g, NEUTRAL, Stone)];
    let (x, y) = (stone.x, stone.y);
    assert_eq!(g.preview_site(House, x, y), None);
    assert_eq!(g.preview_site(Mine, f32::NAN, y), None);
    let preview = g.preview_site(Mine, x, y).unwrap();
    assert_ne!(preview, (x, y));
    g.build(&[worker as u32], Mine, x, y).unwrap();
    let mine = &g.entities[first(&g, 0, Mine)];
    assert_eq!((mine.x, mine.y), preview);
    assert_eq!(mine.site, Some(first(&g, NEUTRAL, Stone) as u32));
}

fn field_test_game() -> Game {
    let mut g = Game::new(4, 3);
    bank(&mut g, 4);
    for e in &mut g.entities {
        if e.p == NEUTRAL {
            e.hp = 0;
        } else if e.kind == Worker {
            e.assign(Action::Idle);
        }
    }
    g
}

#[test]
fn farms_fill_all_eight_shared_edges_in_preview_order() {
    let mut g = field_test_game();
    let (x, y) = (30.5, 30.5);
    g.spawn(4, Mill, x, y);
    let offsets = [
        (0., -2.),
        (2., -2.),
        (2., 0.),
        (2., 2.),
        (0., 2.),
        (-2., 2.),
        (-2., 0.),
        (-2., -2.),
    ];
    let workers: Vec<_> = offsets
        .iter()
        .map(|(dx, dy)| g.spawn(4, Worker, x + dx, y + dy) as u32)
        .collect();
    let before = (g.players[4].wood, g.players[4].pop);
    let mut plots = vec![];
    for (i, (dx, dy)) in offsets.iter().enumerate() {
        assert_eq!(g.farm_site(4, x, y), Some((x + dx, y + dy)));
        assert_eq!(g.preview_site(Farm, x, y), Some((x + dx, y + dy)));
        g.build(&workers, Farm, x, y).unwrap();
        let b = g.entities.last().unwrap();
        assert_eq!((b.kind, b.x, b.y), (Farm, x + dx, y + dy));
        assert_eq!(g.entities[workers[i] as usize].action, Action::Build(b.id));
        assert!(g.farming(b.id));
        plots.push(b.id);
    }
    assert_eq!(g.farm_site(4, x, y), None);
    assert!(g.build(&workers, Farm, x, y).is_err());
    assert_eq!(
        (g.players[4].wood, g.players[4].pop),
        (before.0 - 8 * 65, before.1)
    );
    advance(&mut g, 64);
    assert!(plots
        .iter()
        .all(|&id| g.entities[id as usize].progress < 1.));
    advance(&mut g, 1);
    for (id, w) in plots.into_iter().zip(workers) {
        assert_eq!(g.entities[id as usize].progress, 1.);
        assert_eq!(g.entities[w as usize].action, Action::Gather(id));
    }
}

#[test]
fn farm_snap_rejects_map_edges_resources_and_foundations_and_allows_unit_traffic() {
    let mut g = field_test_game();
    let w = g.spawn(4, Worker, 30.5, 30.5) as u32;
    assert_eq!(g.farm_site(4, 0.7, 10.2), None);
    assert_eq!(g.farm_site(4, 10.2, 79.5), None);
    assert_eq!(g.farm_site(4, f32::NAN, 30.), None);
    assert_eq!(g.farm_site(4, 30.4, 30.1), Some((30.5, 30.5)));
    g.spawn(4, Mill, 30.5, 30.5);
    g.spawn(NEUTRAL, Wood, 30.5, 28.5);
    assert_eq!(g.farm_site(4, 30.5, 30.7), Some((32.5, 28.5)));
    assert_eq!(g.farm_site(4, 27.5, 30.4), Some((28.5, 30.5)));
    assert_eq!(g.farm_site(4, 32.6, 30.3), Some((32.5, 30.5)));
    g.players[4].wood = 64;
    assert!(g.build(&[w], Farm, 30.5, 30.5).is_err());
    assert_eq!(g.players[4].wood, 64);
    g.players[4].wood = 200;
    g.build(&[w], Farm, 30.5, 30.5).unwrap();
    assert!(g.build(&[w], Farm, 30.5, 30.5).is_err());
    assert!(g.build(&[w], House, 32.5, 28.5).is_err());
    assert_eq!(g.players[4].wood, 135);
    assert_eq!(g.farm_site(4, 32.6, 28.6), None);
    assert_eq!(g.farm_site(4, 30.5, 30.5), Some((32.5, 30.5)));
    g.spawn(4, Farm, 50.5, 50.5);
    assert_eq!(g.farm_site(4, 52.9, 50.), Some((52.5, 50.5)));
    let scout = g.spawn(4, Scout, 48., 50.5);
    g.order(&[scout as u32], 53., 50.5, None, false).unwrap();
    advance(&mut g, 12);
    assert!(g.entities[scout].x > 52.5);
    assert_eq!(g.entities[scout].y, 50.5);
}

#[test]
fn sole_farmer_uses_normal_mill_rates_without_consuming_plot_hp() {
    let mut g = field_test_game();
    let (x, y) = (30.5, 30.5);
    let plot = g.spawn(4, Farm, x, y);
    let a = g.spawn(4, Worker, x, y);
    let b = g.spawn(4, Worker, x + 2., y);
    let target = Some(plot as u32);
    g.order(&[b as u32, a as u32], x, y, target, false).unwrap();
    assert_eq!(g.entities[b].action, Action::Idle);
    assert!(g.order(&[b as u32], x, y, target, false).is_err());
    let before = g.players[4].food;
    for _ in 0..2000 {
        g.work(a)
    }
    assert_eq!(g.players[4].food - before, 340);
    let mill = g.spawn(4, Mill, x, y - 2.);
    for _ in 0..2000 {
        g.work(a)
    }
    assert_eq!(g.players[4].food - before, 340 + 391);
    g.entities[mill].upgraded = true;
    for _ in 0..2000 {
        g.work(a)
    }
    assert_eq!(g.players[4].food - before, 340 + 391 + 442);
    assert_eq!(g.entities[plot].hp, 320);
    assert!(g.upgrade(plot as u32).is_err());
    g.stop(&[a as u32]).unwrap();
    assert!(!g.farming(plot as u32));
    let food = g.players[4].food;
    advance(&mut g, 10);
    assert_eq!(g.players[4].food, food);
    g.hurt(plot, 5);
    g.order(&[b as u32], x, y, target, false).unwrap();
    assert_eq!(g.entities[b].action, Action::Build(plot as u32));
    advance(&mut g, 20);
    assert_eq!(g.entities[b].action, Action::Gather(plot as u32));
    assert_eq!(g.entities[plot].hp, 320);
    g.hurt(b, 100);
    assert!(!g.farming(plot as u32));
}

#[test]
fn enemy_can_raid_but_never_harvest_our_plot() {
    let mut g = field_test_game();
    let (x, y) = (30.5, 30.5);
    let plot = g.spawn(4, Farm, x, y);
    let worker = g.spawn(4, Worker, x, y);
    let raider = g.spawn(1, Worker, x + 1., y);
    let enemy_plot = g.spawn(1, Farm, x + 2., y);
    let id = plot as u32;
    g.order(&[worker as u32], x, y, Some(id), false).unwrap();
    g.order_for(1, &[raider as u32], x, y, Some(id), false)
        .unwrap();
    assert_eq!(g.entities[raider].action, Action::Attack(id));
    g.combat(raider);
    assert_eq!(g.entities[plot].hp, 315);
    g.hurt(plot, 320);
    g.work(worker);
    assert_eq!(g.entities[worker].action, Action::Idle);
    assert!(!g.farming(id));
    assert!(!g.farming(enemy_plot as u32));
    assert_eq!(g.farm_site(4, x, y), Some((x, y)));
}

#[test]
fn worker_group_reaches_every_plot_from_one_side_of_the_mill() {
    let mut g = field_test_game();
    let (x, y) = (30.5, 30.5);
    g.spawn(4, Mill, x, y);
    let ids = (0..8)
        .map(|i| g.spawn(4, Worker, x - 5., y + i as f32 - 3.) as u32)
        .collect::<Vec<_>>();
    for _ in 0..8 {
        g.build(&ids, Farm, x, y).unwrap();
    }
    advance(&mut g, 150);
    for &id in &ids {
        let w = &g.entities[id as usize];
        let Action::Gather(plot) = w.action else {
            panic!("Worker {id} never reached plot: {w:?}")
        };
        assert!(g.entities[plot as usize].dist2(w.x, w.y) <= 0.55 * 0.55);
    }
}

#[test]
fn sheltered_farmers_only_resume_if_the_plot_is_still_free() {
    for complete in [false, true] {
        for replace in [false, true] {
            let mut g = field_test_game();
            let tc = g.players[4].keep as u32;
            let worker = g.spawn(4, Worker, 15.5, 15.5);
            let relief = g.spawn(4, Worker, 18.5, 15.5);
            let plot = if complete {
                g.spawn(4, Farm, 18.5, 15.5)
            } else {
                g.foundation(4, Farm, 18.5, 15.5, None)
            } as u32;
            g.order(&[worker as u32], 18.5, 15.5, Some(plot), false)
                .unwrap();
            let old_order = g.entities[worker].action;
            g.order(&[worker as u32], 14.5, 14.5, Some(tc), false)
                .unwrap();
            advance(&mut g, 1);
            assert!(g.entities[worker].sheltered && !g.farming(plot));
            if replace {
                g.order(&[relief as u32], 18.5, 15.5, Some(plot), false)
                    .unwrap();
            }
            g.unload(tc).unwrap();
            let owner = if replace { relief } else { worker };
            let idle = if replace { worker } else { relief };
            assert_eq!(g.entities[owner].action, old_order);
            assert_eq!(g.entities[idle].action, Action::Idle);
        }
    }
}

mod deeds {
    use super::*;

    fn match_for(p: usize) -> Game {
        let mut g = Game::new(p, 3);
        bank(&mut g, p);
        assert!(g.players.iter().all(|seat| seat.deeds == 0));
        g
    }

    // Resolve one real combat order at point-blank range. Clear the two
    // actors after each hit to isolate exactly which event sets each bit.
    fn hit(g: &mut Game, actor: usize, target: Kind) {
        let victim = g.spawn((g.human + 3) % 6, target, 41., 40.);
        g.order(&[actor as u32], 41., 40., Some(victim as u32), false)
            .unwrap();
        g.combat(actor);
        assert!(g.entities[victim].hp < g.entities[victim].max_hp);
        g.hurt(victim, 9999);
        g.hurt(actor, 9999);
    }

    fn attack(g: &mut Game, kind: Kind, target: Kind) {
        let actor = g.spawn(g.human, kind, 40., 40.);
        hit(g, actor, target);
    }

    fn power(g: &mut Game, kind: Kind) {
        let victim = g.spawn((g.human + 3) % 6, kind, 41., 40.);
        g.power(41., 40.).unwrap();
        g.hurt(victim, 9999);
    }

    #[test]
    fn heron_requires_an_actual_graduate_burp_victim_and_age_three_bombard() {
        let mut g = match_for(0);
        let school = g.spawn(0, School, 10., 6.);
        g.entities[school].auto_left = 2;
        g.step();
        assert_eq!(g.players[0].deeds, 0);
        g.step();
        assert_eq!(g.players[0].deeds, 1);
        power(&mut g, Scout);
        assert_eq!(g.players[0].deeds, 3);
        g.age_up().unwrap();
        advance(&mut g, 180);
        attack(&mut g, Siege, House);
        assert_eq!(g.players[0].deeds, 3);
        g.age_up().unwrap();
        advance(&mut g, 300);
        attack(&mut g, Siege, House);
        assert_eq!(g.players[0].deeds, 7);
    }

    #[test]
    fn burd_hooks_a_unit_starts_oil_and_needs_a_charged_knight() {
        let mut g = match_for(1);
        power(&mut g, Worker);
        assert_eq!(g.players[1].deeds, 1);
        g.age_up().unwrap();
        advance(&mut g, 179);
        assert_eq!(g.players[1].deeds, 1);
        g.step();
        assert_eq!(g.players[1].deeds, 3);
        let rider = g.spawn(1, Rider, 40., 40.);
        g.entities[rider].hit = g.tick - 29;
        hit(&mut g, rider, House);
        assert_eq!(g.players[1].deeds, 3);
        attack(&mut g, Rider, House);
        assert_eq!(g.players[1].deeds, 7);
    }

    #[test]
    fn mooch_needs_a_pride_guard_actual_theft_and_a_cookie() {
        let mut g = match_for(2);
        g.players[2].age = 2;
        let guard = g.spawn_specialist(2, Variant::Guard, 40., 40.);
        hit(&mut g, guard, House);
        assert_eq!(g.players[2].deeds, 0);
        attack(&mut g, Spear, House);
        assert_eq!(g.players[2].deeds, 1);
        g.players[5].food = 0;
        attack(&mut g, Rider, House);
        assert_eq!(g.players[2].deeds, 1);
        g.players[5].food = 1;
        attack(&mut g, Rider, House);
        assert_eq!(g.players[5].food, 0);
        assert_eq!(g.players[2].deeds, 3);
        let ram = g.spawn_specialist(2, Variant::Ram, 40., 40.);
        hit(&mut g, ram, House);
        assert_eq!(g.players[2].deeds, 3);
        attack(&mut g, Siege, House);
        assert_eq!(g.players[2].deeds, 7);
    }

    #[test]
    fn salmon_plays_a_note_gets_glasses_and_rides_a_chipking() {
        let mut g = match_for(3);
        attack(&mut g, Rider, House);
        assert_eq!(g.players[3].deeds, 0);
        attack(&mut g, Archer, House);
        assert_eq!(g.players[3].deeds, 1);
        g.age_up().unwrap();
        advance(&mut g, 180);
        assert_eq!(g.players[3].deeds, 3);
        attack(&mut g, Rider, House);
        assert_eq!(g.players[3].deeds, 7);
    }

    #[test]
    fn husky_flashes_a_tower_climbs_a_building_and_fires_rockfall() {
        let mut g = match_for(4);
        g.spawn(4, Scout, 38., 40.); // Camera Flash requires current sight.
        power(&mut g, Tower);
        assert_eq!(g.players[4].deeds, 1);
        attack(&mut g, Spear, Scout);
        assert_eq!(g.players[4].deeds, 1);
        attack(&mut g, Spear, House);
        assert_eq!(g.players[4].deeds, 3);
        g.players[4].age = 2;
        attack(&mut g, Siege, House);
        assert_eq!(g.players[4].deeds, 7);
    }

    #[test]
    fn josh_sends_tony_boosts_the_pack_and_fires_a_titan() {
        let mut g = match_for(5);
        let tony = first(&g, 5, Scout);
        g.entities[tony].x = 40.;
        g.entities[tony].y = 40.;
        hit(&mut g, tony, House);
        assert_eq!(g.players[5].deeds, 1);
        g.spawn(5, Rider, 37., 43.);
        g.power(37., 43.).unwrap();
        assert_eq!(g.players[5].deeds, 3);
        g.players[5].age = 2;
        attack(&mut g, Siege, House);
        assert_eq!(g.players[5].deeds, 7);
    }

    #[test]
    fn davis_deeds_require_training_a_volley_hit_and_a_long_drive() {
        let mut g = match_for(DAVIS);
        let range = g.spawn(DAVIS, Range, 20., 20.);
        g.train(range as u32, Archer).unwrap();
        assert_eq!(g.players[DAVIS].deeds, 0);
        for _ in 0..Archer.ticks() {
            g.produce(range);
        }
        assert_eq!(g.players[DAVIS].deeds, 1);
        power(&mut g, Spear);
        assert_eq!(g.players[DAVIS].deeds, 3);
        g.players[DAVIS].age = 2;
        attack(&mut g, Siege, House);
        assert_eq!(g.players[DAVIS].deeds, 7);
    }

    #[test]
    fn casting_on_your_starting_party_and_hitting_with_another_clans_weapon_do_not_count() {
        for p in 0..CLANS {
            let mut g = match_for(p);
            let home = &g.entities[first(&g, p, Keep)];
            g.power(home.x, home.y).unwrap();
            attack(&mut g, if p == 5 { Archer } else { Scout }, House);
            assert!(g.players.iter().all(|seat| seat.deeds == 0));
        }
    }
}
