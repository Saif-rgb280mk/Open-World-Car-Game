"""Interior design sheet: one entry per car. Colours are sRGB hex; everything not named falls back to the family defaults.
 dash   sculpt of the dashboard      cl  instrument cluster     sc  centre screen [width, height, kind, mount]
 wh     steering wheel               vt  air vents              sh  gear selector     tr  trim material
 a upper  b lower  c accent leather  st stitching  hl roof lining  k light colour of the displays"""
D = dict(dash='sport', cl='dig', sc=None, wh='gt', vt='rect', sh='dct', tr='alu', a=0x1a1a1c, b=0x161618, c=0x1c1c1e, st=0x8a8a88, hl=0x5c5d60, k=0xe8e6de, sued=0, am=0)
C = {
 # ── supercars ──
 'ventaro':   dict(dash='super', cl='one', wh='gt', vt='turbine', tr='carbon', a=0x17171a, b=0x7a3b1c, c=0x7a3b1c, st=0xc8a06a, k=0xf4c20d, dialface=0xe8b400, rim='led', knob=1, slim=1, sh='gate3'),
 'ventaro90': dict(dash='super', cl='curved', wh='gt', vt='slim', tr='carbon', a=0x151517, b=0x8c1410, c=0x8c1410, st=0xd42015, k=0xff3b28, sued=1, rim='led', knob=1, sh='gate3'),
 'toroH':     dict(dash='wedge', cl='dig', wh='hex', vt='hex', tr='carbon', a=0x141416, b=0x151517, c=0x4f7a12, st=0x9be022, k=0xa6f02a, sued=1, toggles=7, flip=1, sc=[.17, .1, 'g', 'in'], sh='flip'),
 'toroA':     dict(dash='wedge', cl='dig', wh='hex', vt='hex', tr='carbon', a=0x141416, b=0x17171a, c=0xb04a08, st=0xff7a1a, k=0xffa23a, toggles=5, flip=1, sc=[.15, .085, 'nav', 'in'], sh='flip'),
 'toroR':     dict(dash='wedge', cl='curved', wh='hex', vt='hex', tr='carbon', a=0x131316, b=0x18141f, c=0x4a1f78, st=0xa070e0, k=0xb98cff, sued=1, toggles=5, flip=1, sc=[.105, .18, 'nav', 'float'], sh='flip'),
 'halden72':  dict(dash='slim', cl='dig', wh='clean', vt='slim', tr='carbon', a=0x161618, b=0x1a1a1c, c=0xb85410, st=0xff7a10, k=0xffa040, sued=1, sc=[.1, .17, 'nav', 'stack'], sh='row'),
 'halden76':  dict(dash='slim', cl='dig', wh='clean', vt='slim', tr='carbon', a=0x121214, b=0x101a2c, c=0x1c4fa0, st=0x4aa0ff, k=0x6ab6ff, sued=1, sc=[.1, .17, 'g', 'stack'], sh='row', mark=0x2f7ae0),
 'molyne':    dict(dash='spine', cl='quad', wh='round3', vt='slim', tr='alu', a=0x0e1c38, b=0x8a4f28, c=0x8a4f28, st=0xe0c090, hl=0x20242c, k=0xf2ead8, top=500, sh='lever'),
 'stahlRS':   dict(dash='level', cl='trio', wh='round3', vt='rect', tr='carbon', a=0x18181a, b=0x141416, c=0x1a1a1c, st=0xd01818, k=0xf4f2ea, sued=1, mark=0xe8c000, sc=[.24, .115, 'g', 'in'], sh='dct', pods=1),
 'nordkron':  dict(dash='slim', cl='curved', wh='race', vt='turbine', tr='carbon', a=0x161719, b=0xb9b4a8, c=0xb9b4a8, st=0x2f8f9c, k=0x72e0ec, sued=1, sc=[.12, .2, 'nav', 'stack'], sh='row'),
 # ── japanese ──
 'ryuR35':    dict(dash='driver', cl='trio', wh='gt', vt='round', tr='carbon', a=0x18181a, b=0x18181a, c=0x2a2a2d, st=0x9a9a9c, k=0xf0f0f0, sc=[.17, .11, 'gauges', 'in'], sh='dct', knobs=3),
 'ryuR34':    dict(dash='jdm', cl='r34', wh='round3', vt='rect', tr='alu', a=0x202023, b=0x1b1b1e, c=0x26262a, st=0x707076, k=0xf2f2ee, sc=[.125, .08, 'gauges', 'top'], sh='manual', shk='ti', knobs=3, radio=1),
 'sora5':     dict(dash='sport', cl='one', wh='gt', vt='turbine', tr='carbon', a=0x17171a, b=0x1b1b1e, c=0xc08a06, st=0xffcf1a, k=0xffd23a, sued=1, mark=0xf2c200, rim='led', toggles=5, flip=1, pods=1, sc=[.225, .088, 'nav', 'float'], sh='dct', knobs=2, dialface=0xe8b400),
 'sora4':     dict(dash='cocoon', cl='trio', wh='sport3', vt='rect', tr='dark', a=0x232326, b=0x1c1c1f, c=0x26262a, st=0x5a5a60, k=0xff9a3c, sh='manual', shk='ball', knobs=3, radio=1),
 'hayaFD':    dict(dash='cocoon', cl='five', wh='dish', vt='round', tr='dark', a=0x1b1b1d, b=0x19191b, c=0x6a0f12, st=0xb01818, k=0xffb060, sh='manual', shk='ball', knobs=3, radio=1),
 'kazeNS':    dict(dash='slim', cl='five', wh='sport3', vt='slim', tr='dark', a=0x1c1c1e, b=0x18181a, c=0x242427, st=0x505054, k=0xffa040, sh='manual', shk='ti', knobs=2, radio=1),
 'raidenWR':  dict(dash='sport', cl='twin', wh='gt', vt='round', tr='alu', a=0x1e1e21, b=0x19191b, c=0x1d1d20, st=0xd01818, k=0xff4a3a, ring=0xd01818, sc=[.16, .095, 'nav', 'in'], boost=1, sh='manual', shk='ball', knobs=3),
 'tsurugi':   dict(dash='jdm', cl='twin', wh='sport3', vt='rect', tr='carbon', a=0x222224, b=0x1c1c1f, c=0x1a2a5a, st=0x3a6ad8, k=0xffffff, ring=0x9a9aa0, sh='manual', shk='ball', knobs=3, radio=1, boost=1),
 'kumo':      dict(dash='jdm', cl='trio', wh='dish', vt='rect', tr='carbon', a=0x1e1e21, b=0x1a1a1d, c=0x7a1f52, st=0xff4fa8, k=0xff8ac8, sh='manual', shk='ball', pod3=1, hydro=1, knobs=3, radio=1, mark=0xff4fa8),
 # ── american ──
 'stallGT':   dict(dash='twincowl', cl='twin', wh='round3', vt='round', tr='alu', a=0x1a1a1d, b=0x1a1a1d, c=0x232328, st=0x8a94a8, k=0xdfe8f4, ring=0xc8ccd0, sc=[.2, .115, 'nav', 'in'], toggles=5, sh='manual', shk='ball', cvent=3),
 'stall500':  dict(dash='twincowl', cl='dig', wh='gt', vt='round', tr='carbon', a=0x161618, b=0x161618, c=0x1a1a1c, st=0x46b04a, k=0x7ce87f, sued=1, sc=[.2, .115, 'g', 'in'], toggles=5, sh='dial', cvent=3, mark=0x46b04a),
 'crestline': dict(dash='wall', cl='dig', wh='square', vt='slim', tr='carbon', a=0x151517, b=0x17171a, c=0xb88a10, st=0xe8b818, k=0xffd84a, sc=[.19, .115, 'nav', 'in'], sh='row'),
 'comaro':    dict(dash='twincowl', cl='quadsq', wh='gt', vt='round', tr='dark', a=0x19191b, b=0x1a1a1d, c=0x7c120e, st=0xd82018, k=0xff5a48, ring=0xb0b4b8, sc=[.19, .11, 'nav', 'in'], sh='dct', am=0xff3020),
 'brawler':   dict(dash='retro', cl='four', wh='round3', vt='rect', tr='dark', a=0x1a1a1c, b=0x1c1c1f, c=0x24140c, st=0xe35205, k=0xffffff, ring=0xb8bcc0, sc=[.19, .115, 'gauges', 'in'], sh='pistol', knobs=3),
 'enforcer':  dict(dash='sport', cl='twin', wh='round3', vt='rect', tr='alu', a=0x1b1c1e, b=0x1b1c1e, c=0x232527, st=0x6a6e72, k=0xff5040, ring=0xa8acb0, sc=[.19, .115, 'nav', 'in'], sh='lever', knobs=3),
 'stall68':   dict(dash='classic', cl='twin', wh='wood', vt='none', tr='wood', a=0x14181f, b=0x122246, c=0x122246, st=0x2a3a60, hl=0xb8b4a8, k=0xeef2e8, ring=0xd8dce0, sh='manual', shk='ball', radio=2, chrome=1, thin=1),
 # ── european ──
 'bayern3':   dict(dash='panel', cl='pan', wh='gt', vt='slim', tr='carbon', a=0x17181a, b=0x5a2c18, c=0x5a2c18, st=0x2a6ad8, k=0x7ab8ff, sc=[.29, .115, 'nav', 'panel'], sh='dct', am=0x2a8cff, mark=0xc02020, hl=0x2a2b2e),
 'bayern4':   dict(dash='panel', cl='pan', wh='gt', vt='slim', tr='carbon', a=0x141517, b=0x141517, c=0xa88a10, st=0xe8c21a, k=0xffe04a, sued=1, sc=[.29, .115, 'g', 'panel'], sh='dct', am=0xffc020, mark=0xc02020),
 'sternC':    dict(dash='sport', cl='twin', wh='gt', vt='turbine', tr='alu', a=0x1a1b1d, b=0x3a3c40, c=0x3a3c40, st=0xa8acb2, k=0xe8f0ff, ring=0xc8ccd0, sc=[.21, .1, 'nav', 'tablet'], sh='stalk', cvent=3, hl=0x4a4c50),
 'sternGT':   dict(dash='wide', cl='dig', wh='gt', vt='turbine', tr='carbon', a=0x161618, b=0x161618, c=0xb08a10, st=0xe8c020, k=0xffd63a, sued=1, sc=[.235, .115, 'nav', 'tablet'], cvent=4, v8=1, sh='nub'),
 'auren':     dict(dash='mono', cl='dig', wh='gt', vt='turbine', tr='carbon', a=0x1a1c1f, b=0x1c1e22, c=0x2e3a48, st=0xa8b4c0, k=0xff5544, sh='lever', climate=1),
 'stahlTS':   dict(dash='level', cl='trio', wh='round3', vt='slim', tr='alu', a=0x1a1614, b=0x5c1c1c, c=0x5c1c1c, st=0xb06a50, k=0xf4f2ea, sc=[.265, .115, 'nav', 'in'], sh='nub', hl=0x26201e),
 'stahl73':   dict(dash='klassik', cl='five', wh='classic', vt='none', tr='dark', a=0x19191a, b=0x1c1c1c, c=0x222222, st=0x3a3a3a, hl=0xd0ccc0, k=0xf0f0e8, ring=0x2a2a2a, sh='manual', shk='long', radio=2, thin=1, chrome=1),
 'cinque':    dict(dash='retro5', cl='mono', wh='gt', vt='round', tr='paint', a=0x1c1c1e, b=0x222224, c=0x8a1410, st=0xd82018, k=0xffb050, ring=0xd0d4d8, sc=[.155, .092, 'media', 'in'], sh='highman', boost=1, hl=0xc8c4ba),
 'golf':      dict(dash='panel2', cl='dig', wh='gt', vt='rect', tr='gloss', a=0x1a1a1c, b=0x1c1c1f, c=0x222226, st=0xd01818, k=0xff5a50, sc=[.225, .125, 'nav', 'tilt'], sh='nub', am=0xe01818, hl=0x2a2a2d),
    'ohm':       dict(dash='ev', cl='holo', wh='halo', vt='none', tr='alu', a=0xb9bcbd, b=0x2a2d30, c=0xc6c8c8, st=0x22d8d0, hl=0x202428, k=0x58f0e0, sh='none', am=0x38f0e0, clear=1, open=1),
 # ── race ──
 'vgt3':      dict(dash='race', cl='race', wh='race', vt='hose', tr='carbon', a=0x121214, b=0x101012, c=0x181818, st=0x8a1010, k=0xff4a30, sued=1, sw=12, sh='none', bare=0x5a5c5e),
 'bgt4':      dict(dash='raceroad', cl='race', wh='race', vt='hose', tr='carbon', a=0x141416, b=0x121214, c=0x181818, st=0x2a6ad8, k=0x6ab0ff, sued=1, sw=8, sh='none', bare=0xb8bab8),
 'cup':       dict(dash='race', cl='race', wh='race', vt='hose', tr='carbon', a=0x131315, b=0x111113, c=0x181818, st=0x18a0b0, k=0x4ae0f0, sued=1, sw=10, sh='none', bare=0xc4c6c4),
 'btcc':      dict(dash='raceroad', cl='race', wh='rally', vt='hose', tr='carbon', a=0x151517, b=0x131315, c=0x181818, st=0xf2c200, k=0xffe050, sued=1, sw=8, sh='seq', bare=0xb8bab8),
 'proto':     dict(dash='race', cl='wheel', wh='formula', vt='none', tr='carbon', a=0x0f0f11, b=0x0e0e10, c=0x161616, st=0xb8d020, k=0xd8ff40, sued=1, sw=10, sh='none', bare=0x18181a),
 'formula':   dict(dash='formula', cl='wheel', wh='formula', vt='none', tr='carbon', a=0x0f0f11, b=0x0e0e10, c=0x161616, st=0x4a80ff, k=0x8ab8ff, sued=1, sh='none'),
 'raidenRC':  dict(dash='rally', cl='race', wh='rally', vt='hose', tr='carbon', a=0x17171a, b=0x141416, c=0x181818, st=0xf0c810, k=0xffe04a, sued=1, sw=9, sh='seq', hydro=1, codrv=1, mark=0xf0c810, bare=0x0a2f8c),
 # ── off-road ──
 'mustanger': dict(dash='upright', cl='dig', wh='off', vt='rect', tr='body2', tr2=0x6a4a30, a=0x1e2022, b=0x6e452a, c=0x6e452a, st=0xe08a50, k=0xffb070, sc=[.27, .15, 'nav', 'in'], sh='dial', grab=1, hl=0x3a3a3a, toggles=6, offsw=1),
 'jeeper':    dict(dash='upright', cl='twin', wh='off', vt='round', tr='paint', a=0x1c1c1e, b=0x1e1e20, c=0x242426, st=0xc02018, k=0xff6a50, ring=0x8a8e92, sc=[.2, .12, 'nav', 'in'], sh='lever2', grab=1, knobs=3, hl=0x2a2a2c, cvent=2),
 'gwagen':    dict(dash='panel2', cl='pan', wh='gt', vt='turbine', tr='wood', wood=0x4a3222, a=0x161616, b=0x7a4a2c, c=0x7a4a2c, st=0xd8b088, k=0xdfeaff, sc=[.29, .115, 'nav', 'panel'], cvent=2, sh='stalk', locks=1, grab=1, hl=0x9a8a78, am=0xffa050),
 'defend':    dict(dash='beam', cl='dig', wh='off', vt='slim', tr='body2', tr2=0x6a7468, a=0x1c1e1c, b=0x33362f, c=0x5a4a38, st=0xa89878, k=0xe0f0e0, sc=[.215, .125, 'nav', 'in'], sh='stub', hl=0x8a8a80, knobs=2),
 'cruiser':   dict(dash='upright', cl='four', wh='lux', vt='rect', tr='wood', wood=0x5a3820, a=0x2a2420, b=0xa89274, c=0xa89274, st=0xe0d0b0, k=0xffffff, ring=0xc0c4c8, sc=[.27, .15, 'nav', 'float'], sh='lever', knobs=2, hl=0xc4baa6, locks=1),
 'raptor':    dict(dash='upright', cl='dig', wh='off', vt='rect', tr='carbon', a=0x1a1c1e, b=0x20242a, c=0x1f3f66, st=0x4a90d8, k=0x7ac0ff, sc=[.27, .155, 'gauges', 'in'], sh='lever', grab=1, over=6, knobs=2, mark=0x4a90d8, hl=0x2e3034, wide=1),
 'buggy':     dict(dash='tube', cl='race', wh='rally', vt='none', tr='alu', a=0x1a1a1c, b=0x161618, c=0xa01410, st=0xd82018, k=0xff5a40, sued=1, sw=10, sh='seq', hydro=1, dials2=1, bare=0xb0b2b4, mark=0xd82018),
}
def of(i): return {**D, **C[i]}
