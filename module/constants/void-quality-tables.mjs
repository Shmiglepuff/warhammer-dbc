// Книга Пустоты, с. 55–108. Выборы и фиксированные эффекты качества по страницам таблиц.
export const VOID_QUALITY_SECTIONS = {
  "56": {
    poor: {"pick":2,"options":[{"key":"maneuverable:-5","label":"Maneuverable (−5)","prop":{"key":"maneuverable","value":"-5","rating":-5.0,"additive":true}},{"key":"fast:-2","label":"Fast (−2)","prop":{"key":"fast","value":"-2","rating":-2.0,"additive":true}},{"key":"thrust:-2","label":"Thrust (−2)","prop":{"key":"thrust","value":"-2","rating":-2.0,"additive":true}},{"key":"gen-4","label":"P.Gen −4","field":"power","delta":4},{"key":"spc+2","label":"SPC +2","field":"space","delta":2},{"key":"fragileEngine","label":"Fragile Engine","prop":{"key":"fragileEngine"}},{"key":"voidShadow:-10/-10","label":"Void Shadow (−10/−10)","prop":{"key":"voidShadow","value":"-10/-10","rating":-10.0,"additive":true,"scope":"-10","rating2":-10}}]},
    good: {"pick":1,"options":[{"key":"maneuverable:+3","label":"Maneuverable (+3)","prop":{"key":"maneuverable","value":"+3","rating":3.0,"additive":true}},{"key":"thrust:+2","label":"Thrust (+2)","prop":{"key":"thrust","value":"+2","rating":2.0,"additive":true}},{"key":"gen+2","label":"P.Gen +2","field":"power","delta":-2},{"key":"spc-1","label":"SPC −1","field":"space","delta":-1}]},
    best: {"pick":2,"options":[{"key":"maneuverable:+5","label":"Maneuverable (+5)","prop":{"key":"maneuverable","value":"+5","rating":5.0,"additive":true}},{"key":"fast:+1","label":"Fast (+1)","prop":{"key":"fast","value":"+1","rating":1.0,"additive":true}},{"key":"thrust:+3","label":"Thrust (+3)","prop":{"key":"thrust","value":"+3","rating":3.0,"additive":true}},{"key":"gen+4","label":"P.Gen +4","field":"power","delta":-4},{"key":"spc-2","label":"SPC −2","field":"space","delta":-2},{"key":"efficientDrive","label":"Efficient Drive","prop":{"key":"efficientDrive"}},{"key":"voidShadow:+10/+10","label":"Void Shadow (+10/+10)","prop":{"key":"voidShadow","value":"+10/+10","rating":10.0,"additive":true,"scope":"+10","rating2":10}}]}
  },
  "59": {
    poor: {"pick":2,"options":[{"key":"scentInWarp:+5","label":"Scent in Warp (+5)","prop":{"key":"scentInWarp","value":"+5","rating":5.0,"additive":true}},{"key":"warpSpeed:+1d10 дней","label":"Warp Speed (+1d10 дней)","prop":{"key":"warpSpeed","value":"+1d10 дней"}},{"key":"warpLuring:-2","label":"Warp Luring (−2)","prop":{"key":"warpLuring","value":"-2","rating":-2.0,"additive":true}},{"key":"e+2","label":"P +2","field":"power","delta":2},{"key":"spc+2","label":"SPC +2","field":"space","delta":2}]},
    good: {"pick":1,"options":[{"key":"scentInWarp:-3","label":"Scent in Warp (−3)","prop":{"key":"scentInWarp","value":"-3","rating":-3.0,"additive":true}},{"key":"warpSpeed:-1d5 дней","label":"Warp Speed (−1d5 дней)","prop":{"key":"warpSpeed","value":"-1d5 дней"}},{"key":"warpLuring:+1","label":"Warp Luring (+1)","prop":{"key":"warpLuring","value":"+1","rating":1.0,"additive":true}},{"key":"e-1","label":"P −1","field":"power","delta":-1},{"key":"spc-1","label":"SPC −1","field":"space","delta":-1}]},
    best: {"pick":2,"options":[{"key":"scentInWarp:-5","label":"Scent in Warp (−5)","prop":{"key":"scentInWarp","value":"-5","rating":-5.0,"additive":true}},{"key":"warpSpeed:-1d10 дней","label":"Warp Speed (−1d10 дней)","prop":{"key":"warpSpeed","value":"-1d10 дней"}},{"key":"warpLuring:+2","label":"Warp Luring (+2)","prop":{"key":"warpLuring","value":"+2","rating":2.0,"additive":true}},{"key":"e-2","label":"P −2","field":"power","delta":-2},{"key":"spc-2","label":"SPC −2","field":"space","delta":-2}]}
  },
  "60": {
    poor: {"pick":2,"options":[{"key":"e+2","label":"P +2","field":"power","delta":2},{"key":"spc+2","label":"SPC +2","field":"space","delta":2},{"key":"flickeringShield","label":"Flickering Shield","prop":{"key":"flickeringShield"}}]},
    good: {"pick":1,"options":[{"key":"e-1","label":"P −1","field":"power","delta":-1},{"key":"spc-1","label":"SPC −1","field":"space","delta":-1},{"key":"repulsionEffect","label":"Repulsion Effect","prop":{"key":"repulsionEffect"}}]},
    best: {"pick":2,"options":[{"key":"e-2","label":"P −2","field":"power","delta":-2},{"key":"spc-2","label":"SPC −2","field":"space","delta":-2},{"key":"repulsionEffect","label":"Repulsion Effect","prop":{"key":"repulsionEffect"}}]}
  },
  "62": {
    poor: {"pick":0,"fixed":[{"key":"controlFeatures:-10/Navigation (Warp)","label":"Control Features (−10/Navigation (Warp))","prop":{"key":"controlFeatures","value":"-10/Navigation (Warp)","rating":-10.0,"additive":true,"scope":"Navigation (Warp)"}},{"key":"scentInWarp:+5","label":"Scent in Warp (+5)","prop":{"key":"scentInWarp","value":"+5","rating":5.0,"additive":true}}]},
    good: {"pick":1,"options":[{"key":"controlFeatures:+5/Navigation (Warp)","label":"Control Features (+5/Navigation (Warp))","prop":{"key":"controlFeatures","value":"+5/Navigation (Warp)","rating":5.0,"additive":true,"scope":"Navigation (Warp)"}},{"key":"scentInWarp:-3","label":"Scent in Warp (−3)","prop":{"key":"scentInWarp","value":"-3","rating":-3.0,"additive":true}}]},
    best: {"pick":0,"fixed":[{"key":"controlFeatures:+10/Navigation (Warp)","label":"Control Features (+10/Navigation (Warp))","prop":{"key":"controlFeatures","value":"+10/Navigation (Warp)","rating":10.0,"additive":true,"scope":"Navigation (Warp)"}},{"key":"scentInWarp:-5","label":"Scent in Warp (−5)","prop":{"key":"scentInWarp","value":"-5","rating":-5.0,"additive":true}}]}
  },
  "63": {
    poor: {"pick":2,"options":[{"key":"e+2","label":"P +2","field":"power","delta":2},{"key":"spc+2","label":"SPC +2","field":"space","delta":2},{"key":"enduringSpirit:-2","label":"Enduring Spirit (−2)","prop":{"key":"enduringSpirit","value":"-2","rating":-2.0,"additive":true}},{"key":"crowded:-1","label":"Crowded (−1)","prop":{"key":"crowded","value":"-1","rating":-1.0,"additive":true}}]},
    good: {"pick":1,"options":[{"key":"e-1","label":"P −1","field":"power","delta":-1},{"key":"spc-1","label":"SPC −1","field":"space","delta":-1},{"key":"highSpirit:+1","label":"High Spirit (+1)","prop":{"key":"highSpirit","value":"+1","rating":1.0,"additive":true}}]},
    best: {"pick":2,"options":[{"key":"e-2","label":"P −2","field":"power","delta":-2},{"key":"spc-2","label":"SPC −2","field":"space","delta":-2},{"key":"highSpirit:+2","label":"High Spirit (+2)","prop":{"key":"highSpirit","value":"+2","rating":2.0,"additive":true}},{"key":"crowded:+1","label":"Crowded (+1)","prop":{"key":"crowded","value":"+1","rating":1.0,"additive":true}}]}
  },
  "64": {
    poor: {"pick":2,"options":[{"key":"e+2","label":"P +2","field":"power","delta":2},{"key":"spc+2","label":"SPC +2","field":"space","delta":2},{"key":"enduringSpirit:-2","label":"Enduring Spirit (−2)","prop":{"key":"enduringSpirit","value":"-2","rating":-2.0,"additive":true}},{"key":"crowded:-1","label":"Crowded (−1)","prop":{"key":"crowded","value":"-1","rating":-1.0,"additive":true}}]},
    good: {"pick":1,"options":[{"key":"e-1","label":"P −1","field":"power","delta":-1},{"key":"spc-1","label":"SPC −1","field":"space","delta":-1},{"key":"highSpirit:+1","label":"High Spirit (+1)","prop":{"key":"highSpirit","value":"+1","rating":1.0,"additive":true}}]},
    best: {"pick":2,"options":[{"key":"e-2","label":"P −2","field":"power","delta":-2},{"key":"spc-2","label":"SPC −2","field":"space","delta":-2},{"key":"highSpirit:+2","label":"High Spirit (+2)","prop":{"key":"highSpirit","value":"+2","rating":2.0,"additive":true}},{"key":"crowded:+1","label":"Crowded (+1)","prop":{"key":"crowded","value":"+1","rating":1.0,"additive":true}}]}
  },
  "65": {
    poor: {"pick":2,"options":[{"key":"e+2","label":"P +2","field":"power","delta":2},{"key":"spc+2","label":"SPC +2","field":"space","delta":2},{"key":"controlFeatures:-10/Command","label":"Control Features (−10/Command)","prop":{"key":"controlFeatures","value":"-10/Command","rating":-10.0,"additive":true,"scope":"Command"}},{"key":"aimer:-5","label":"Aimer (−5)","prop":{"key":"aimer","value":"-5","rating":-5.0,"additive":true}}]},
    good: {"pick":1,"options":[{"key":"e-1","label":"P −1","field":"power","delta":-1},{"key":"spc-1","label":"SPC −1","field":"space","delta":-1},{"key":"controlFeatures:+5/Command","label":"Control Features (+5/Command)","prop":{"key":"controlFeatures","value":"+5/Command","rating":5.0,"additive":true,"scope":"Command"}}]},
    best: {"pick":2,"options":[{"key":"e-2","label":"P −2","field":"power","delta":-2},{"key":"spc-2","label":"SPC −2","field":"space","delta":-2},{"key":"controlFeatures:+10/Command","label":"Control Features (+10/Command)","prop":{"key":"controlFeatures","value":"+10/Command","rating":10.0,"additive":true,"scope":"Command"}},{"key":"aimer:+5","label":"Aimer (+5)","prop":{"key":"aimer","value":"+5","rating":5.0,"additive":true}}]}
  },
  "66": {
    poor: {"pick":2,"options":[{"key":"e+1","label":"P +1","field":"power","delta":1},{"key":"spc+1","label":"SPC +1","field":"space","delta":1},{"label":"Усталость за дни в варпе — раз в 25 дней (а не 30)","fatigueDays":25,"key":"fatigueDays"},{"key":"scentInWarp:+3","label":"Scent in Warp (+3)","prop":{"key":"scentInWarp","value":"+3","rating":3.0,"additive":true}}]},
    good: {"pick":1,"options":[{"key":"e-1","label":"P −1","field":"power","delta":-1},{"key":"spc-1","label":"SPC −1","field":"space","delta":-1},{"label":"Усталость за дни в варпе — раз в 40 дней (а не 30)","fatigueDays":40,"key":"fatigueDays"},{"key":"scentInWarp:-2","label":"Scent in Warp (−2)","prop":{"key":"scentInWarp","value":"-2","rating":-2.0,"additive":true}}]},
    best: {"pick":2,"options":[{"key":"e-1","label":"P −1","field":"power","delta":-1},{"key":"spc-1","label":"SPC −1","field":"space","delta":-1},{"label":"Усталость за дни в варпе — раз в 50 дней (а не 30)","fatigueDays":50,"key":"fatigueDays"},{"key":"scentInWarp:-3","label":"Scent in Warp (−3)","prop":{"key":"scentInWarp","value":"-3","rating":-3.0,"additive":true}},{"key":"robustDesign:7","label":"Robust Design (7)","prop":{"key":"robustDesign","value":"7","rating":7.0,"additive":false}}]}
  },
  "67": {
    poor: {"pick":2,"options":[{"key":"e+1","label":"P +1","field":"power","delta":1},{"key":"spc+1","label":"SPC +1","field":"space","delta":1},{"key":"controlFeatures:-10/Астропатия","label":"Control Features (−10/Астропатия)","prop":{"key":"controlFeatures","value":"-10/Астропатия","rating":-10.0,"additive":true,"scope":"Астропатия"}},{"key":"pc-1","label":"PC −1 (псайкеры, не ниже 1)","field":"pc","delta":-1}]},
    good: {"pick":1,"options":[{"key":"e-1","label":"P −1","field":"power","delta":-1},{"key":"spc-1","label":"SPC −1","field":"space","delta":-1},{"key":"controlFeatures:+5/Астропатия","label":"Control Features (+5/Астропатия)","prop":{"key":"controlFeatures","value":"+5/Астропатия","rating":5.0,"additive":true,"scope":"Астропатия"}},{"key":"pc+1","label":"PC +1 (псайкеры)","field":"pc","delta":1}]},
    best: {"pick":2,"options":[{"key":"e-1","label":"P −1","field":"power","delta":-1},{"key":"spc-1","label":"SPC −1","field":"space","delta":-1},{"key":"controlFeatures:+10/Астропатия","label":"Control Features (+10/Астропатия)","prop":{"key":"controlFeatures","value":"+10/Астропатия","rating":10.0,"additive":true,"scope":"Астропатия"}},{"key":"pc+1","label":"PC +1 (псайкеры)","field":"pc","delta":1}]}
  },
  "68": {
    poor: {"pick":2,"options":[{"key":"e+2","label":"P +2","field":"power","delta":2},{"key":"dt-10","label":"DT −10","field":"dt","delta":-10},{"key":"rng-5","label":"RNG −5","field":"rng","delta":-5},{"label":"авгуры Повреждаются, когда корабль таранит или его таранят","key":"rule-083e80"}]},
    good: {"pick":1,"options":[{"key":"e-1","label":"P −1","field":"power","delta":-1},{"key":"dt+5","label":"DT +5","field":"dt","delta":5},{"key":"rng+2","label":"RNG +2","field":"rng","delta":2}]},
    best: {"pick":2,"options":[{"key":"e-2","label":"P −2","field":"power","delta":-2},{"key":"dt+10","label":"DT +10","field":"dt","delta":10},{"key":"rng+5","label":"RNG +5","field":"rng","delta":5}]}
  },
  "70": {
    poor: {"pick":2,"options":[{"key":"e+2","label":"P +2","field":"power","delta":2},{"key":"spc+2","label":"SPC +2","field":"space","delta":2},{"key":"s-2","label":"S −2","field":"s","delta":-2},{"key":"dmg-2","label":"Dmg −2","field":"dmg","delta":-2},{"key":"crit+1","label":"Crit +1","field":"crit","delta":1},{"key":"rng-2","label":"RNG −2","field":"rng","delta":-2},{"key":"aimer:-10","label":"Aimer (−10)","prop":{"key":"aimer","value":"-10","rating":-10.0,"additive":true}},{"key":"slowReload","label":"Slow Reload","prop":{"key":"slowReload"}}]},
    good: {"pick":1,"options":[{"key":"e-1","label":"P −1","field":"power","delta":-1},{"key":"spc-1","label":"SPC −1","field":"space","delta":-1},{"key":"dmg+1","label":"Dmg +1","field":"dmg","delta":1},{"key":"rng+1","label":"RNG +1","field":"rng","delta":1},{"key":"aimer:+5","label":"Aimer (+5)","prop":{"key":"aimer","value":"+5","rating":5.0,"additive":true}}]},
    best: {"pick":2,"options":[{"key":"e-2","label":"P −2","field":"power","delta":-2},{"key":"spc-2","label":"SPC −2","field":"space","delta":-2},{"key":"s+1","label":"S +1","field":"s","delta":1},{"key":"dmg+2","label":"Dmg +2","field":"dmg","delta":2},{"key":"crit-1","label":"Crit −1","field":"crit","delta":-1},{"key":"rng+2","label":"RNG +2","field":"rng","delta":2},{"key":"aimer:+10","label":"Aimer (+10)","prop":{"key":"aimer","value":"+10","rating":10.0,"additive":true}},{"key":"chainReaction:2","label":"Chain Reaction (2)","prop":{"key":"chainReaction","value":"2","rating":2.0,"additive":false}},{"key":"havoc:1","label":"Havoc (1)","prop":{"key":"havoc","value":"1","rating":1.0,"additive":false}},{"key":"remove-slowReload","label":"снять Slow Reload","remove":"slowReload"}]}
  },
  "77": {
    poor: {"pick":2,"options":[{"key":"e+2","label":"P +2","field":"power","delta":2},{"key":"spc+2","label":"SPC +2","field":"space","delta":2},{"key":"dmg-2","label":"Dmg −2","field":"dmg","delta":-2},{"key":"crit+2","label":"Crit +2","field":"crit","delta":2},{"key":"rng-4","label":"RNG −4","field":"rng","delta":-4},{"key":"aimer:-5","label":"Aimer (−5)","prop":{"key":"aimer","value":"-5","rating":-5.0,"additive":true}},{"key":"slowReload","label":"Slow Reload","prop":{"key":"slowReload"}}]},
    good: {"pick":1,"options":[{"key":"e-1","label":"P −1","field":"power","delta":-1},{"key":"spc-1","label":"SPC −1","field":"space","delta":-1},{"key":"dmg+1","label":"Dmg +1","field":"dmg","delta":1},{"key":"crit-1","label":"Crit −1","field":"crit","delta":-1},{"key":"rng+2","label":"RNG +2","field":"rng","delta":2},{"key":"aimer:+5","label":"Aimer (+5)","prop":{"key":"aimer","value":"+5","rating":5.0,"additive":true}}]},
    best: {"pick":2,"options":[{"key":"e-2","label":"P −2","field":"power","delta":-2},{"key":"spc-2","label":"SPC −2","field":"space","delta":-2},{"key":"s+1","label":"S +1","field":"s","delta":1},{"key":"dmg+2","label":"Dmg +2","field":"dmg","delta":2},{"key":"crit-2","label":"Crit −2","field":"crit","delta":-2},{"key":"rng+4","label":"RNG +4","field":"rng","delta":4},{"key":"aimer:+10","label":"Aimer (+10)","prop":{"key":"aimer","value":"+10","rating":10.0,"additive":true}},{"key":"chainReaction:2","label":"Chain Reaction (2)","prop":{"key":"chainReaction","value":"2","rating":2.0,"additive":false}},{"key":"havoc:1","label":"Havoc (1)","prop":{"key":"havoc","value":"1","rating":1.0,"additive":false}}]}
  },
  "80": {
    poor: {"pick":2,"options":[{"key":"e+2","label":"P +2","field":"power","delta":2},{"key":"spc+2","label":"SPC +2","field":"space","delta":2},{"key":"rng-4","label":"RNG −4","field":"rng","delta":-4},{"label":"точка выстрела не ближе 10 ПЕ","minRange":10,"key":"minRange"}]},
    good: {"pick":1,"options":[{"key":"e-1","label":"P −1","field":"power","delta":-1},{"key":"spc-1","label":"SPC −1","field":"space","delta":-1},{"key":"rng+4","label":"RNG +4","field":"rng","delta":4},{"label":"точка выстрела не ближе 4 ПЕ","minRange":4,"key":"minRange"}]},
    best: {"pick":2,"options":[{"key":"e-2","label":"P −2","field":"power","delta":-2},{"key":"spc-2","label":"SPC −2","field":"space","delta":-2},{"key":"rng+8","label":"RNG +8","field":"rng","delta":8},{"label":"точка выстрела не ближе 2 ПЕ","minRange":2,"key":"minRange"},{"key":"aimer:+5","label":"Aimer (+5)","prop":{"key":"aimer","value":"+5","rating":5.0,"additive":true}}]}
  },
  "81": {
    poor: {"pick":2,"options":[{"key":"e+2","label":"P +2","field":"power","delta":2},{"key":"spc+2","label":"SPC +2","field":"space","delta":2},{"key":"s-2","label":"S −2","field":"s","delta":-2},{"label":"крюйт-камера вмещает вдвое меньше торпед","magMult":0.5,"key":"magMult"}]},
    good: {"pick":1,"options":[{"key":"e-1","label":"P −1","field":"power","delta":-1},{"key":"spc-1","label":"SPC −1","field":"space","delta":-1},{"label":"крюйт-камера вмещает в 1,5 раза больше торпед","magMult":1.5,"key":"magMult"}]},
    best: {"pick":2,"options":[{"key":"e-2","label":"P −2","field":"power","delta":-2},{"key":"spc-2","label":"SPC −2","field":"space","delta":-2},{"key":"s+1","label":"S +1","field":"s","delta":1},{"label":"крюйт-камера вмещает вдвое больше торпед","magMult":2,"key":"magMult"},{"key":"remove-explosive","label":"снять Explosive","remove":"explosive"}]}
  },
  "82": {
    poor: {"pick":2,"options":[{"key":"spc+2","label":"SPC +2","field":"space","delta":2},{"key":"s-1","label":"S −1","field":"s","delta":-1},{"key":"maneuverable:-5","label":"Maneuverable (−5)","prop":{"key":"maneuverable","value":"-5","rating":-5.0,"additive":true}},{"key":"controlFeatures:-10/Переоснастить ордонанс","label":"Control Features (−10/Переоснастить ордонанс)","prop":{"key":"controlFeatures","value":"-10/Переоснастить ордонанс","rating":-10.0,"additive":true,"scope":"Переоснастить ордонанс"}},{"key":"controlFeatures:-10/Подготовить эскадрилью","label":"Control Features (−10/Подготовить эскадрилью)","prop":{"key":"controlFeatures","value":"-10/Подготовить эскадрилью","rating":-10.0,"additive":true,"scope":"Подготовить эскадрилью"}}]},
    good: {"pick":1,"options":[{"key":"spc-1","label":"SPC −1","field":"space","delta":-1},{"key":"controlFeatures:+5/Переоснастить ордонанс","label":"Control Features (+5/Переоснастить ордонанс)","prop":{"key":"controlFeatures","value":"+5/Переоснастить ордонанс","rating":5.0,"additive":true,"scope":"Переоснастить ордонанс"}},{"key":"controlFeatures:+5/Подготовить эскадрилью","label":"Control Features (+5/Подготовить эскадрилью)","prop":{"key":"controlFeatures","value":"+5/Подготовить эскадрилью","rating":5.0,"additive":true,"scope":"Подготовить эскадрилью"}}]},
    best: {"pick":2,"options":[{"key":"spc-2","label":"SPC −2","field":"space","delta":-2},{"key":"s+1","label":"S +1","field":"s","delta":1},{"key":"controlFeatures:+10/Переоснастить ордонанс","label":"Control Features (+10/Переоснастить ордонанс)","prop":{"key":"controlFeatures","value":"+10/Переоснастить ордонанс","rating":10.0,"additive":true,"scope":"Переоснастить ордонанс"}},{"key":"controlFeatures:+10/Подготовить эскадрилью","label":"Control Features (+10/Подготовить эскадрилью)","prop":{"key":"controlFeatures","value":"+10/Подготовить эскадрилью","rating":10.0,"additive":true,"scope":"Подготовить эскадрилью"}}]}
  },
  "84": {
    poor: {"pick":0,"fixed":[{"label":"LC вдвое меньше","lcMult":0.5,"key":"lcMult"}]},
    good: {"pick":0,"fixed":[{"label":"LC ×1,5","lcMult":1.5,"key":"lcMult"}]},
    best: {"pick":0,"fixed":[{"label":"LC ×2","lcMult":2,"key":"lcMult"}]}
  },
  "86": {
    poor: {"pick":0,"fixed":[{"label":"PC вдвое меньше","pcMult":0.5,"key":"pcMult"}]},
    good: {"pick":0,"fixed":[{"label":"PC ×1,5","pcMult":1.5,"key":"pcMult"}]},
    best: {"pick":0,"fixed":[{"label":"PC ×2","pcMult":2,"key":"pcMult"}]}
  },
  "87": {
    poor: {"pick":2,"options":[{"key":"e+1","label":"P +1","field":"power","delta":1},{"key":"spc+1","label":"SPC +1","field":"space","delta":1},{"key":"travelSupplies:-1","label":"Travel Supplies (−1)","prop":{"key":"travelSupplies","value":"-1","rating":-1.0,"additive":true}},{"key":"enduringSpirit:-1","label":"Enduring Spirit (−1)","prop":{"key":"enduringSpirit","value":"-1","rating":-1.0,"additive":true}}]},
    good: {"pick":1,"options":[{"key":"e-1","label":"P −1","field":"power","delta":-1},{"key":"spc-1","label":"SPC −1","field":"space","delta":-1},{"key":"travelSupplies:+1","label":"Travel Supplies (+1)","prop":{"key":"travelSupplies","value":"+1","rating":1.0,"additive":true}},{"key":"highSpirit:+1","label":"High Spirit (+1)","prop":{"key":"highSpirit","value":"+1","rating":1.0,"additive":true}}]},
    best: {"pick":2,"options":[{"key":"e-2","label":"P −2","field":"power","delta":-2},{"key":"spc-1","label":"SPC −1","field":"space","delta":-1},{"key":"travelSupplies:+2","label":"Travel Supplies (+2)","prop":{"key":"travelSupplies","value":"+2","rating":2.0,"additive":true}},{"key":"highSpirit:+1","label":"High Spirit (+1)","prop":{"key":"highSpirit","value":"+1","rating":1.0,"additive":true}}]}
  },
  "88": {
    poor: {"pick":2,"options":[{"key":"e+2","label":"P +2","field":"power","delta":2},{"key":"spc+1","label":"SPC +1","field":"space","delta":1},{"key":"highSpirit:-1","label":"High Spirit (−1)","prop":{"key":"highSpirit","value":"-1","rating":-1.0,"additive":true}},{"key":"ruggedHull:-1","label":"Rugged Hull (−1)","prop":{"key":"ruggedHull","value":"-1","rating":-1.0,"additive":true}},{"key":"explosive","label":"Explosive","prop":{"key":"explosive"}}]},
    good: {"pick":1,"options":[{"key":"e-1","label":"P −1","field":"power","delta":-1},{"key":"spc-1","label":"SPC −1","field":"space","delta":-1},{"key":"highSpirit:+1","label":"High Spirit (+1)","prop":{"key":"highSpirit","value":"+1","rating":1.0,"additive":true}}]},
    best: {"pick":2,"options":[{"key":"e-2","label":"P −2","field":"power","delta":-2},{"key":"spc-1","label":"SPC −1","field":"space","delta":-1},{"key":"highSpirit:+2","label":"High Spirit (+2)","prop":{"key":"highSpirit","value":"+2","rating":2.0,"additive":true}},{"key":"robustDesign:7","label":"Robust Design (7)","prop":{"key":"robustDesign","value":"7","rating":7.0,"additive":false}}]}
  }
};

// Исключения из паспортов: условия заменяют общие эффекты, цена качества остаётся.
export const VOID_QUALITY_MODELS = {
  "drive-necron-inertialess-drive-6d9c228": {
    poor: {"pick":0,"fixed":[{"key":"fasterThanLight:2","label":"Faster Than Light (2)","prop":{"key":"fasterThanLight","value":"2","rating":2.0,"additive":false},"replace":true}]},
    good: {"pick":0,"fixed":[{"key":"fasterThanLight:1.25","label":"Faster Than Light (1.25)","prop":{"key":"fasterThanLight","value":"1.25","rating":1.25,"additive":false},"replace":true}]},
    best: {"pick":0,"fixed":[{"key":"fasterThanLight:0.75","label":"Faster Than Light (0.75)","prop":{"key":"fasterThanLight","value":"0.75","rating":0.75,"additive":false},"replace":true}]}
  },
  "drive-necron-inertialess-drive-c077299": {
    poor: {"pick":0,"fixed":[{"key":"fasterThanLight:2","label":"Faster Than Light (2)","prop":{"key":"fasterThanLight","value":"2","rating":2.0,"additive":false},"replace":true}]},
    good: {"pick":0,"fixed":[{"key":"fasterThanLight:1.25","label":"Faster Than Light (1.25)","prop":{"key":"fasterThanLight","value":"1.25","rating":1.25,"additive":false},"replace":true}]},
    best: {"pick":0,"fixed":[{"key":"fasterThanLight:0.75","label":"Faster Than Light (0.75)","prop":{"key":"fasterThanLight","value":"0.75","rating":0.75,"additive":false},"replace":true}]}
  },
  "drive-necron-inertialess-drive-589ecbc": {
    poor: {"pick":0,"fixed":[{"key":"fasterThanLight:2","label":"Faster Than Light (2)","prop":{"key":"fasterThanLight","value":"2","rating":2.0,"additive":false},"replace":true}]},
    good: {"pick":0,"fixed":[{"key":"fasterThanLight:1.25","label":"Faster Than Light (1.25)","prop":{"key":"fasterThanLight","value":"1.25","rating":1.25,"additive":false},"replace":true}]},
    best: {"pick":0,"fixed":[{"key":"fasterThanLight:0.75","label":"Faster Than Light (0.75)","prop":{"key":"fasterThanLight","value":"0.75","rating":0.75,"additive":false},"replace":true}]}
  },
  "drive-necron-inertialess-drive-5b86540": {
    poor: {"pick":0,"fixed":[{"key":"fasterThanLight:2","label":"Faster Than Light (2)","prop":{"key":"fasterThanLight","value":"2","rating":2.0,"additive":false},"replace":true}]},
    good: {"pick":0,"fixed":[{"key":"fasterThanLight:1.25","label":"Faster Than Light (1.25)","prop":{"key":"fasterThanLight","value":"1.25","rating":1.25,"additive":false},"replace":true}]},
    best: {"pick":0,"fixed":[{"key":"fasterThanLight:0.75","label":"Faster Than Light (0.75)","prop":{"key":"fasterThanLight","value":"0.75","rating":0.75,"additive":false},"replace":true}]}
  },
  "warp-klenova-class-m-warp-engine": {
    good: {"pick":0,"fixed":[{"key":"warpLuring:3","label":"Warp Luring (3)","prop":{"key":"warpLuring","value":"3","rating":3.0,"additive":false},"replace":true}]},
    best: {"pick":0,"fixed":[{"key":"warpLuring:5","label":"Warp Luring (5)","prop":{"key":"warpLuring","value":"5","rating":5.0,"additive":false},"replace":true}]}
  },
  "hold-psi-protected-storage": {
    poor: {"pick":0,"fixed":[{"label":"хранилище собрано из малых отдельных капсул. Оно вмещает артефакты, но не людей и не псайкеров","key":"rule-57afc3"}]},
    good: {"pick":0,"fixed":[{"label":"хранилище бронировано. Первое Повреждение хранилища выводит из строя только броню, а само хранилище остаётся целым. Однако пока броню не починят, следующее Повреждение действует как обычно","key":"rule-0a0fe7"}]},
    best: {"pick":0,"fixed":[{"label":"хранилище бронировано, как у Good.Q, и к тому же экранировано. Тест Psyniscience(P) −30 замечает «пузырь пустоты» только вплотную. Входы в отсек скрыты, и тесты поиска отсека получают −30 даже у тех, кто знает, что он есть","key":"rule-66ed4e"}]}
  },
  "hold-titan-hold": {
    poor: {"pick":0,"fixed":[{"label":"высадка и подъём титанов идут вдвое дольше","key":"rule-210695"}]},
    good: {"pick":0,"fixed":[{"label":"отсек просторнее и лучше оснащён: +10 к тестам обслуживания, перевооружения и ремонта титанов","key":"rule-a4d7fb"}]},
    best: {"pick":0,"fixed":[{"label":"отсек вмещает две манипулы или одну манипулу и столько оснастки, что бонус к тестам обслуживания, перевооружения и ремонта титанов — +20","key":"rule-4ccbc6"}]}
  },
  "hold-distributed-cargo-hold": {
    poor: {"pick":0,"fixed":[{"label":"штраф на ремонт увеличивается до −15","key":"rule-0f0eea"}]},
    good: {"pick":0,"fixed":[{"label":"штраф на ремонт снижается до −5","key":"rule-8a7238"}]},
    best: {"pick":0,"fixed":[{"label":"обнаружение груза Направленной авгурией требует 5+ Успехов","key":"rule-3fb2f6"}]}
  },
  "hold-descent-landing-hold": {
    poor: {"pick":0,"fixed":[{"label":"LC вдвое меньше","lcMult":0.5,"key":"lcMult"}]},
    good: {"pick":0,"fixed":[{"label":"LC ×1,5","lcMult":1.5,"key":"lcMult"}]},
    best: {"pick":0,"fixed":[{"label":"LC ×2","lcMult":2,"key":"lcMult"}]}
  },
  "hold-astartes-cells": {
    poor: {"pick":0,"fixed":[{"label":"кельи теряют Control Features (+20/переговоры о перевозке, службе и размещении астартес)","key":"rule-9c5648"}]},
    good: {"pick":1,"options":[{"key":"e-1","label":"P −1","field":"power","delta":-1},{"key":"spc-1","label":"SPC −1","field":"space","delta":-1},{"label":"Control Features переговоров становится +30","key":"rule-318eca"}]},
    best: {"pick":2,"options":[{"key":"e-2","label":"P −2","field":"power","delta":-2},{"key":"spc-2","label":"SPC −2","field":"space","delta":-2},{"label":"Control Features переговоров становится +30","key":"rule-318eca"},{"label":"Control Features абордажа становится +40","key":"rule-b693f3"}]}
  },
  "hold-null-bay": {
    poor: {"pick":0,"fixed":[{"label":"каждую неделю перевозки 1d5 заключённых с чертой Psyker умирают от страданий","key":"rule-70335a"}]},
    good: {"pick":1,"options":[{"key":"e-1","label":"P −1","field":"power","delta":-1},{"key":"spc-1","label":"SPC −1","field":"space","delta":-1},{"label":"Удержание ведьмы вмещает 150 псайкеров","psyCapacity":150,"key":"psyCapacity"},{"key":"key","label":"Эхо страданий даёт High Spirit (−2)","prop":{"key":"highSpirit","value":"-2","rating":-2.0,"additive":true},"replace":true}]},
    best: {"pick":2,"options":[{"key":"e-2","label":"P −2","field":"power","delta":-2},{"key":"spc-2","label":"SPC −2","field":"space","delta":-2},{"label":"Удержание ведьмы вмещает 200 псайкеров","psyCapacity":200,"key":"psyCapacity"},{"key":"key","label":"Эхо страданий даёт High Spirit (−1)","prop":{"key":"highSpirit","value":"-1","rating":-1.0,"additive":true},"replace":true}]}
  },
  "supplemental-arrester-engines": {
    poor: {"pick":0,"fixed":[{"label":"ломаются при 2+ Провалах","key":"rule-9b8543"}]},
    good: {"pick":0,"fixed":[{"label":"модификатор становится +15","key":"rule-472736"}]},
    best: {"pick":0,"fixed":[{"label":"модификатор становится +20, а поломка происходит при 4+ Провалах","key":"rule-07eb1c"}]}
  },
  "supplemental-secondary-reactors-6d9c228": {
    poor: {"pick":0,"fixed":[{"label":"штраф на тест Tech-Use(I) становится −20","key":"rule-287cb2"}]},
    good: {"pick":0,"fixed":[{"label":"корабль получает +2 к SPD на 2 СХ, а затем SPD падает на 1 на следующий СХ","key":"rule-5a7f67"}]},
    best: {"pick":0,"fixed":[{"label":"корабль получает +3 к SPD на 2 СХ, а затем SPD падает на 1 на следующий СХ","key":"rule-718d25"}]}
  },
  "supplemental-secondary-reactors-f69a24c": {
    poor: {"pick":0,"fixed":[{"label":"штраф на тест Tech-Use(I) становится −20","key":"rule-287cb2"}]},
    good: {"pick":0,"fixed":[{"label":"корабль получает +2 к SPD на 2 СХ, а затем SPD падает на 1 на следующий СХ","key":"rule-5a7f67"}]},
    best: {"pick":0,"fixed":[{"label":"корабль получает +3 к SPD на 2 СХ, а затем SPD падает на 1 на следующий СХ","key":"rule-718d25"}]}
  },
  "supplemental-secondary-reactors-4e96174": {
    poor: {"pick":0,"fixed":[{"label":"штраф на тест Tech-Use(I) становится −20","key":"rule-287cb2"}]},
    good: {"pick":0,"fixed":[{"label":"корабль получает +2 к SPD на 2 СХ, а затем SPD падает на 1 на следующий СХ","key":"rule-5a7f67"}]},
    best: {"pick":0,"fixed":[{"label":"корабль получает +3 к SPD на 2 СХ, а затем SPD падает на 1 на следующий СХ","key":"rule-718d25"}]}
  },
  "supplemental-secondary-reactors-26ea69d": {
    poor: {"pick":0,"fixed":[{"label":"штраф на тест Tech-Use(I) становится −20","key":"rule-287cb2"}]},
    good: {"pick":0,"fixed":[{"label":"корабль получает +2 к SPD на 2 СХ, а затем SPD падает на 1 на следующий СХ","key":"rule-5a7f67"}]},
    best: {"pick":0,"fixed":[{"label":"корабль получает +3 к SPD на 2 СХ, а затем SPD падает на 1 на следующий СХ","key":"rule-718d25"}]}
  },
  "supplemental-overload-shield-capacitors": {
    poor: {"pick":0,"fixed":[{"label":"даже удачный перезапуск от этого узла поднимает щиты не полностью. До конца боя VS корабля становится на 1 ниже","key":"rule-78ea57"}]},
    good: {"pick":0,"fixed":[{"label":"узел даёт ещё два Аварийных перезапуска за бой","key":"rule-dae856"}]},
    best: {"pick":0,"fixed":[{"label":"узел даёт ещё два Аварийных перезапуска за бой, а VS корабля повышается на 1","prop":{"key":"advancedShields","rating":1},"key":"prop"}]}
  },
  "supplemental-superior-damage-control": {
    good: {"pick":0,"fixed":[{"label":"при разгерметизации CP падает на 1d5 −1","key":"rule-abbfa9"}]},
    best: {"pick":0,"fixed":[{"label":"системы автоматически герметизируют и вентилируют загоревшийся узел, и пожар не распространяется на другие узлы","key":"rule-a2503b"}]}
  },
  "supplemental-targeting-matrix": {
    poor: {"pick":0,"fixed":[{"label":"бонус к BS распространяется только на одно заданное орудие","key":"rule-7bc501"}]}
  },
  "supplemental-turbobatteries": {
    poor: {"pick":0,"fixed":[{"label":"RNG макробатареи падает на 1","macroRange":-1,"key":"macroRange"}]},
    good: {"pick":0,"fixed":[{"label":"RNG макробатареи вырастает на 1","macroRange":1,"key":"macroRange"}]},
    best: {"pick":0,"fixed":[{"label":"макробатарея получает Aimer (+5)","macroAimer":5,"key":"macroAimer"}]}
  },
  "supplemental-atomic": {
    poor: {"pick":0,"fixed":[{"label":"наносит 1d5 +2 попаданий","key":"rule-00a551"}]},
    good: {"pick":0,"fixed":[{"label":"наносит 1d5 +5 попаданий","key":"rule-d30203"}]},
    best: {"pick":0,"fixed":[{"label":"наносит фиксированные 10 попаданий","key":"rule-f26353"}]}
  },
  "supplemental-crew-servitorization": {
    poor: {"pick":0,"fixed":[{"label":"CR снижается до 30","crewRating":30,"key":"crewRating"}]},
    good: {"pick":0,"fixed":[{"label":"CR повышается до 40","crewRating":40,"key":"crewRating"}]},
    best: {"pick":0,"fixed":[{"label":"CR повышается до 45","crewRating":45,"key":"crewRating"}]}
  },
  "supplemental-cherubim-aerie": {
    poor: {"pick":0,"fixed":[{"key":"highSpirit:-2","label":"High Spirit (−2)","prop":{"key":"highSpirit","value":"-2","rating":-2.0,"additive":true},"replace":true}]},
    good: {"pick":0,"fixed":[{"label":"Control Features становится +10/CR при простом ручном труде","key":"rule-95be15"}]},
    best: {"pick":0,"fixed":[{"label":"Control Features становится +15/CR при простом ручном труде","key":"rule-849683"}]}
  },
  "supplemental-crew-improvements": {
    poor: {"pick":0,"fixed":[{"key":"highSpirit:+1","label":"High Spirit (+1)","prop":{"key":"highSpirit","value":"+1","rating":1.0,"additive":true},"replace":true}]},
    good: {"pick":0,"fixed":[{"key":"highSpirit:+3","label":"High Spirit (+3)","prop":{"key":"highSpirit","value":"+3","rating":3.0,"additive":true},"replace":true}]},
    best: {"pick":0,"fixed":[{"key":"highSpirit:+5","label":"High Spirit (+5)","prop":{"key":"highSpirit","value":"+5","rating":5.0,"additive":true},"replace":true}]}
  },
  "supplemental-ostentatious-displays-of-wealth": {
    poor: {"pick":0,"fixed":[{"label":"модификатор снижается до +5","key":"rule-04b6c5"}]},
    good: {"pick":0,"fixed":[{"label":"модификатор вырастает до +15","key":"rule-e29ea0"}]},
    best: {"pick":0,"fixed":[{"label":"модификатор вырастает до +20","key":"rule-2f7b8e"}]}
  },
  "supplemental-storm-trooper-detachment": {
    good: {"pick":0,"fixed":[{"label":"тесты Command(F) на Ударил-отступил или Отражение абордажа получают +5","key":"rule-2e4ee5"}]},
    best: {"pick":0,"fixed":[{"label":"тесты Command(F) на Ударил-отступил или Отражение абордажа получают +10","key":"rule-036802"}]}
  },
  "supplemental-disciplinarium": {
    good: {"pick":0,"fixed":[{"key":"controlFeatures:+10/подавление бунта","label":"Control Features (+10/подавление бунта)","prop":{"key":"controlFeatures","value":"+10/подавление бунта","rating":10.0,"additive":true,"scope":"подавление бунта"},"replace":true}]},
    best: {"pick":0,"fixed":[{"label":"Control Features (+10/подавление бунта), CM повышается не на 2, а на 3","key":"rule-99b59c"}]}
  },
  "supplemental-resolution-arena": {
    poor: {"pick":0,"fixed":[{"key":"highSpirit:+2","label":"High Spirit (+2)","prop":{"key":"highSpirit","value":"+2","rating":2.0,"additive":true},"replace":true}]},
    good: {"pick":0,"fixed":[{"key":"controlFeatures:+10/подавление бунта","label":"Control Features (+10/подавление бунта)","prop":{"key":"controlFeatures","value":"+10/подавление бунта","rating":10.0,"additive":true,"scope":"подавление бунта"},"replace":true}]},
    best: {"pick":0,"fixed":[{"key":"controlFeatures:+10/подавление бунта","label":"Control Features (+10/подавление бунта)","prop":{"key":"controlFeatures","value":"+10/подавление бунта","rating":10.0,"additive":true,"scope":"подавление бунта"},"replace":true},{"key":"highSpirit:+5","label":"High Spirit (+5)","prop":{"key":"highSpirit","value":"+5","rating":5.0,"additive":true},"replace":true}]}
  },
  "supplemental-vaulted-ceilings-f4c997d": {
    poor: {"pick":0,"fixed":[{"label":"занимают на 1 SPC больше","field":"space","delta":1,"key":"field"}]},
    good: {"pick":0,"fixed":[{"key":"highSpirit:+7","label":"High Spirit (+7)","prop":{"key":"highSpirit","value":"+7","rating":7.0,"additive":true},"replace":true}]},
    best: {"pick":0,"fixed":[{"key":"highSpirit:+10","label":"High Spirit (+10)","prop":{"key":"highSpirit","value":"+10","rating":10.0,"additive":true},"replace":true}]}
  },
  "supplemental-vaulted-ceilings-ec85abf": {
    poor: {"pick":0,"fixed":[{"label":"занимают на 1 SPC больше","field":"space","delta":1,"key":"field"}]},
    good: {"pick":0,"fixed":[{"key":"highSpirit:+7","label":"High Spirit (+7)","prop":{"key":"highSpirit","value":"+7","rating":7.0,"additive":true},"replace":true}]},
    best: {"pick":0,"fixed":[{"key":"highSpirit:+10","label":"High Spirit (+10)","prop":{"key":"highSpirit","value":"+10","rating":10.0,"additive":true},"replace":true}]}
  },
  "supplemental-vaulted-ceilings-c077299": {
    poor: {"pick":0,"fixed":[{"label":"занимают на 1 SPC больше","field":"space","delta":1,"key":"field"}]},
    good: {"pick":0,"fixed":[{"key":"highSpirit:+7","label":"High Spirit (+7)","prop":{"key":"highSpirit","value":"+7","rating":7.0,"additive":true},"replace":true}]},
    best: {"pick":0,"fixed":[{"key":"highSpirit:+10","label":"High Spirit (+10)","prop":{"key":"highSpirit","value":"+10","rating":10.0,"additive":true},"replace":true}]}
  },
  "supplemental-vaulted-ceilings-471ecc2": {
    poor: {"pick":0,"fixed":[{"label":"занимают на 1 SPC больше","field":"space","delta":1,"key":"field"}]},
    good: {"pick":0,"fixed":[{"key":"highSpirit:+7","label":"High Spirit (+7)","prop":{"key":"highSpirit","value":"+7","rating":7.0,"additive":true},"replace":true}]},
    best: {"pick":0,"fixed":[{"key":"highSpirit:+10","label":"High Spirit (+10)","prop":{"key":"highSpirit","value":"+10","rating":10.0,"additive":true},"replace":true}]}
  },
  "supplemental-starchart-collection": {
    poor: {"pick":0,"fixed":[{"label":"на бросках 1d10 нужно выкинуть 10","key":"rule-6241db"}]},
    good: {"pick":0,"fixed":[{"label":"на бросках 1d10 нужно выкинуть 8+","key":"rule-d15116"}]},
    best: {"pick":0,"fixed":[{"label":"на бросках 1d10 нужно выкинуть 7+","key":"rule-353d09"}]}
  }
};
