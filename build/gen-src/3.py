 ('skywave/about.html','Who made Skywave','Who made Skywave and why.'),
 ('skywave/log.html',"What's changed in Skywave",'The Skywave change log.'),
 ('lorenz/','Lorenz','A daily puzzle on the Lorenz SZ40/42 cipher machine that Bletchley Park called Tunny. Set the twelve wheels and read the intercept. Free, no account, no cookies.'),
 ('lorenz/help.html','How to play Lorenz','The rules of the daily Lorenz puzzle.'),
 ('lorenz/about.html','Why I built Lorenz','Why I built Lorenz.'),
 ('lorenz/log.html',"What's changed in Lorenz",'The Lorenz change log.'),
 ('enigma-machine/','Enigma Machine Simulator','A historically accurate Enigma I simulator with a daily code breaking puzzle. Rotors I to V, reflector B, rings, plugboard and double stepping. Free, no account, no cookies.'),
 ('chernobyl-reactor-simulator/','Chernobyl Reactor Simulator','A simplified RBMK-1000 reactor simulator game with daily scenarios: control rods, graphite tips, the void coefficient, xenon and AZ-5. A game, not a training tool.'),
 ('apollo-lunar-landing-game/','Apollo Lunar Landing Game','Land the Apollo lunar module with real lunar gravity, engine thrust and fuel use. A new landing site every day. Free, no account, no cookies.'),
 ('booster-landing-game/','Booster Landing Game','A fan-made game. Land a slim DEXM Labs booster on a drone ship at sea with throttle, engine gimbal, thrusters, grid fins and landing legs, through wind gusts and a pitching, heaving deck, or catch a giant stainless steel booster with the launch tower arms. Seven levels, a five second replay. Independent and fan-made. Free, no account, no cookies.'),
 ('docking-run-game/','Docking Run','A space station docking game. Fly a crew capsule onto a docking port with 6DOF rigid body physics, RCS thrusters at real positions, Clohessy-Wiltshire orbital mechanics, time warp and real docking limits. Five runs from a 30 m final approach to a 2 km rendezvous and a night pass. Free, no account, no cookies.'),
 ('glider-thermals-game/','Glider Thermals Game','Fly a sailplane with a realistic glide polar, stall and speed to fly. Thermals under cumulus with circling birds, ridge lift and mountain wave, a vario that beeps as you climb, cross country routes with turnpoints and landing out in a field. Seven flights, autotrim assist, and a Daily Drop task.'),
 ('helicopter-sling-load-game/','Helicopter Sling Load Game','Fly a heavy lift helicopter with a load on a rope, with real pendulum physics, downwash and wind. Seven jobs from a first crate to a rooftop AC unit, a forest log, a fire bucket and a bridge span, graded S to D, plus a Daily Drop. Free, no account.'),
 ('callsign-catch/','Callsign Catch','A free plane spotting card game. Type the callsign, registration or hex code of a plane on a flight tracker or overhead; if the live adsb.lol feed shows it flying right now you catch a card for its aircraft type, logged with time, altitude and speed. Rarity by type, sets, a daily wanted plane, export and import. No account.'),
 ('tolerance/','Tolerance','A daily engineering puzzle. One mechanism, six guesses at the output, each one higher, lower or within 5%. Free, no account, no cookies.'),
 ('flight-path/','Flight Path','A daily path puzzle on a radar grid. Draw one path through every square, past the numbered beacons in order. One answer per puzzle, a new one every UTC day, plus endless practice. Free, no account, no cookies.'),
 ('scale-it/','Scale It','A free daily size puzzle. Five rounds on the real size of aircraft, rockets and famous structures, the same for every player by the UK date. After each answer they park side by side at true scale. Free, no account, no cookies.'),
 ('missions/mmx/','MMX mission explained: interactive simulation','Mission Replays: a time slider through JAXA\'s MMX mission to Phobos, from the H3 launch on 20 October 2026 to the planned sample return in 2031, with a heliocentric view and a Mars and Phobos close view.')]
urls=[('','2026-12-07'),('callsign-catch/','2026-12-07'),('apollo-lunar-landing-game/','2026-12-07'),('repurposed/','2026-12-07'),('privacy/','2026-12-07'),('cookies/','2026-12-07'),('terms/','2026-12-07'),('disclaimer/','2026-12-07')]
(S/'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+''.join(f'  <url><loc>https://dexmlabs.app/{u}</loc><lastmod>{d}</lastmod></url>\n' for u,d in urls)+'</urlset>\n')
print('sitemap',len(urls))
(S/'robots.txt').write_text('User-agent: *\nAllow: /\n\nSitemap: https://dexmlabs.app/sitemap.xml\n')
(S/'llms.txt').write_text('# DEXM Labs\n\nhttps://dexmlabs.app/\nhttps://dexmlabs.app/callsign-catch/\nhttps://dexmlabs.app/apollo-lunar-landing-game/\nhttps://dexmlabs.app/repurposed/\nhttps://dexmlabs.app/privacy/\nhttps://dexmlabs.app/cookies/\nhttps://dexmlabs.app/terms/\nhttps://dexmlabs.app/disclaimer/\n')
(S/f'{INDEXNOW_KEY}.txt').write_text(INDEXNOW_KEY)
print('ok')
