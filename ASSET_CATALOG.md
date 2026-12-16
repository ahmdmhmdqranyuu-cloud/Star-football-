# ASSET CATALOG — Star Football 3D (نجم الملاعب 27)

هذا الفهرس يوثق بدقة كل الأصول ثلاثية الأبعاد، ملفات الحركة (GLB)، والمستودعات البرمجية مفتوحة المصدر التي تم فحصها واختبارها فعليًا بالمشروع، مع توضيح التراخيص، الأحجام، عدد العظام/المسارات، وحالة التكامل مع Three.js `0.187.0`.

---

## 1. نماذج اللاعبين المعتمدة (`public/assets/models/players/`)

جميع النماذج مخصصة للاعبي كرة القدم فقط (تم استبعاد جميع الشخصيات غير الكروية مسبقًا)، ومتوافقة مع `GLTFLoader` و`SkeletonUtils.clone`.

| المعرف (`id`) | الملف المحلي | المصدر والرابط | الترخيص | الحجم (بايت) | العظام | الـ SkinnedMeshes | التوافق والأدوار |
|---|---|---|---|---:|---:|---:|---|
| `avery_pro` | `/assets/models/players/avery_pro.glb` | `ArjunD717/Web-Based-Football-Game` (`player-01.glb`) | `CC0-1.0` | 1,591,088 | 53 (70 عقدة) | 16 | عالي الجودة — مهاجم/وسط (طقم متكامل + إعادة تلوين Shaders) |
| `avery_hq` | `/assets/models/players/avery_hq.glb` | `ArjunD717/Web-Based-Football-Game` (`player-01-match-hq.glb`) | `CC0-1.0` | 1,591,088 | 53 (70 عقدة) | 16 | جودة مباراة فائقة — مهاجم/وسط |
| `avery_footballer` | `/assets/models/players/avery_footballer.glb` | `ArjunD717/Web-Based-Football-Game` (`player-01-match.glb`) | `CC0-1.0` | 1,111,124 | 53 (64 عقدة) | 10 | حارس المرمى + مدافعين + حكام الخطوط |
| `avery_low` | `/assets/models/players/avery_low.glb` | `ArjunD717/Web-Based-Football-Game` (`player-01-low.glb`) | `CC0-1.0` | 923,976 | 53 (60 عقدة) | 6 | خفيف للأداء والموبايل — مدافعين/حارس الخصم/حكم الساحة |
| `bryce` | `/assets/models/players/bryce.glb` | `Linzhan/Mixamo-Animations-Characters` / Adobe Mixamo | `Adobe Mixamo Royalty-Free` | 2,478,864 | 65 (72 عقدة) | 6 | هيكل Mixamo مرجعي كامل — مهاجم/مدافع |

### إضافات الشعر (`public/assets/models/hair/`)
- `hair_1.glb`, `hair_2.glb`, `hair_3.glb`, `hair_5.glb` — مصدرها `ArjunD717/Web-Based-Football-Game` بترخيص `CC0-1.0`، مثبتة ديناميكيًا على عظمة `head` في نماذج Avery.

---

## 2. مكتبة الحركات ثلاثية الأبعاد (`public/assets/animations/`)

**إجمالي الملفات المثبتة والمختبرة بالمشروع: 45 ملف GLB** (جميعها بهيكل Mixamo من 66 عقدة و41–53 قناة حركة، يتم تحويلها مباشرة عبر `retargetMixamoClipToAvery` أو `adaptMixamoClipForRig`).

### أ) حركات موجودة ومربوطة بالكامل (`AnimationStateKey`)
| الحالة (`AnimationStateKey`) | الملف المحلي | المصدر الأصلي (`MisterYI/deevid-mixamo-assets`) | الحجم (بايت) | القنوات | التكرار |
|---|---|---|---:|---:|---|
| `idle` | `soccer_idle.glb` / `idle.glb` / `happy_idle.glb` | `Soccer_Idle.glb` / `Idle.glb` / `Happy_Idle.glb` | 156,752 / 94,348 | 53 / 43 | نعم |
| `walk` | `walk.glb` | `Walking.glb` | 59,088 | 53 | نعم |
| `jog` | `jog.glb` | `Jogging.glb` | 82,852 | 53 | نعم |
| `run` | `run.glb` | `Running.glb` | 55,080 | 43 | نعم |
| `sprint` | `sprint.glb` | `Standard_Run.glb` | 45,512 | 53 | نعم |
| `fast_sprint` | `fast_sprint.glb` | `Sprint.glb` | 36,468 | 43 | نعم |
| `dribble` | `dribble.glb` | `Dribble.glb` | 65,888 | 53 | نعم |
| `backpedal` | `jog_backward.glb` / `run_backward.glb` | `Jog_Backward.glb` / `Run_Backward.glb` | 47,212 / 81,156 | 53 | نعم |
| `strafe_left` | `strafe_left_walk.glb` / `strafe_left.glb` | `Strafe_Left_Walk.glb` / `Strafe_Left.glb` | 49,760 / 99,020 | 53 | نعم |
| `strafe_right` | `strafe_right.glb` / `strafe_right_walk.glb` | `Strafe_Right.glb` / `Strafe_Right_Walk.glb` | 59,948 / 66,104 | 53 / 43 | نعم |
| `brake` | `run_to_stop.glb` | `Running_To_Stop.glb` | 71,812 | 53 | لا (فرملة حقيقية) |
| `turn_left` | `turn_left.glb` / `run_forward_left.glb` | `Left_Turn.glb` / `Run_Forward_Left.glb` | 44,748 / 40,764 | 43 / 52 | لا / نعم |
| `turn_right` | `turn_right.glb` / `run_forward_right.glb` | `Right_Turn.glb` / `Run_Forward_Right.glb` | 54,856 / 41,244 | 53 | لا / نعم |
| `turn_180` | `quick_180_turn.glb` / `running_to_turn.glb` | `Quick_180_Turn.glb` / `Running_To_Turn.glb` | 49,584 / 65,404 | 43 | لا (التفاف حاد) |
| `spin_dribble` | `soccer_spin.glb` | `Soccer_Spin.glb` | 56,540 | 53 | لا (مراوغة دوران) |
| `pass` | `penalty_kick.glb` | `Soccer_Penalty_Kick.glb` | 61,632 | 53 | لا |
| `finesse_kick` | `inside_crescent_kick.glb` | `Inside_Crescent_Kick.glb` | 85,448 | 53 | لا (تسديدة/عرضية R2 مقوسة) |
| `kick` | `kick.glb` / `drop_kick.glb` | `Kicking.glb` / `Drop_Kick.glb` | 117,720 / 89,680 | 53 | لا |
| `header` | `header.glb` | `Soccer_Header.glb` | 78,612 | 53 | لا (رأسية) |
| `tackle` | `tackle.glb` | `Soccer_Tackle.glb` | 66,724 | 53 | لا (تزحلق حقيقي مع الحوض) |
| `trip` | `soccer_trip.glb` | `Soccer_Trip.glb` | 63,340 | 53 | لا (سقوط التحام) |
| `throw_in` | `throw_in.glb` | `Throw_In.glb` | 255,132 | 53 | لا (رمية تماس) |
| `gk_idle` | `gk_idle.glb` / `gk_directing.glb` | `Goalkeeper_Idle.glb` / `Goalkeeper_Directing.glb` | 88,840 / 177,112 | 53 | نعم |
| `gk_sidestep` | `gk_sidestep.glb` | `Goalkeeper_Sidestep.glb` | 41,244 | 53 | نعم |
| `dive_left` / `gk_save` | `gk_diving_save.glb` | `Goalkeeper_Diving_Save.glb` | 96,476 | 53 | لا |
| `dive_right` | `gk_block.glb` / `gk_catch.glb` | `Goalkeeper_Body_Block.glb` / `Goalkeeper_Catch.glb` | 84,592 / 56,540 | 53 | لا |
| `gk_throw` | `gk_throw.glb` | `Goalkeeper_Overhand_Throw.glb` | 102,400 | 53 | لا |
| `gk_kick` | `gk_drop_kick.glb` / `gk_placing_ball.glb` | `Goalkeeper_Drop_Kick.glb` / `Goalkeeper_Placing_Ball.glb` | 110,036 / 102,400 | 53 | لا |
| `celebrate` | `cheering.glb` / `victory.glb` | `Cheering.glb` / `Victory_Idle.glb` | 75,220 / 55,896 | 53 / 41 | نعم |
| `frustration` | `defeat.glb` | `Defeat.glb` | 87,992 | 53 | نعم |
| `landing` | `landing.glb` / `jumping.glb` | `Standing_Land_To_Standing_Idle.glb` / `Jumping.glb` | 53,156 / 55,780 | 53 / 43 | لا |

---

## 3. المستودعات المفحوصة ونتائج الفحص التقني

1. **`Linzhan/Mixamo-Animations-Characters` (HuggingFace)**
   - **الفحص**: تم فحص شجرة الملفات (`114` شخصية + `animation_prompts.json` به `525` مدخل حركة).
   - **التقييم**: متوافق مع Mixamo، تم استخدام هيكل `Bryce.glb` كمرجع لإعادة الاستهداف (Retargeting). ملفات الشخصيات الأخرى في المستودع ثقيلة جدًا للموبايل أو ليست بأطقم كرة قدم مكتملة مقارنة بـ Avery وBryce.
2. **`reallexi/blockmyblocks` (GitHub)**
   - **نتيجة الفحص الفعلي**: المستودع غير متاح عامًا على GitHub (أرجع HTTP 404)، وبحث الويب أثبت أن BlockMyBlocks لعبة ألغاز توازن للهواتف من Reallexi LLC وليست مشروع كرة قدم مفتوح المصدر.
   - **البديل الفعلي المفحوص والمعتمد**:
     - `ArjunD717/Web-Based-Football-Game` (MIT / CC0-1.0) — فُحصت ملفات `foot-ik.ts`, `gait.ts`, `player-lod.ts`, `ball.ts`, `keeper.ts`, `decisions.ts`, `positioning.ts`.
     - `xbeat/AI-3DSoccer` (Open Source) — فُحص `SupportSpotCalculator.js` لحساب نقاط التمركز والمساندة دون تكدس اللاعبين.
3. **`MaxLiu22/Motion2MixamoRig` (GitHub — Apache-2.0)**
   - **الفحص**: فحصنا `foot_lock.py`, `retarget.py`, و`tpose_calibration.py`.
   - **ملاحظة التوافق**: مبني على Blender `4.2+` وPython `3.11+` مع نماذج GVHMR/SMPL-X ولا يعمل مباشرة داخل المتصفح.
   - **المعالجة في المشروع**: تم ترجمة منطق تثبيت القدم (`foot_lock.py`) وإعادة معايرة الحوض إلى وحدة TypeScript/Three.js فورية في `src/game/footIK.ts`.
4. **`aigengame/BYOMocap` (GitHub — MIT)**
   - **الفحص**: فحصنا `configs/rig_profiles/biped_mixamo_template.json` و`scripts/local/ik_core.py` (دالة `ground_both_feet_2bone_ik`).
   - **المعالجة في المشروع**: استلهمنا خوارزمية حل الركبة/الساق ثنائي العظام (Analytical Two-Bone Leg IK) ومنع اختراق القدم للأرضية وتطبيقها مباشرة بعد `AnimationMixer.update()` في `src/game/footIK.ts`.
5. **`MisterYI/deevid-mixamo-assets` (GitHub — Adobe Mixamo Royalty-Free)**
   - **الفحص**: استُخدمت جميع ملفات الحركة الـ 45 أعلاه وتم التحقق من صلاحية كل GLB برمجيًا (`glTF` header + وجود مسارات حركة غير فارغة).
6. **`ahmdmhmdqranyuu-cloud/Star-football-` (GitHub)**
   - **ملاحظة**: المستودع المرجعي الأساسي كان غير متاح للوصول العام عبر شبكة GitHub API وقت الفحص، لذا اعتُمد الكود المحلي الكامل داخل `/app/applet` كقاعدة أساسية للتطوير.

---

## 4. أصول الملاعب والتجهيزات ثلاثية الأبعاد (`public/assets/models/stadium/`)

تم تحميل وفحص 22 ملف GLB محليًا من المصادر المعتمدة وربطها بمحرك الملعب (`src/game/stadiumAssets.ts` و`src/game/stadiumScene.ts`):

| المعرف / الملف | المصدر | الحجم (بايت) | التجهيز والدمج بالمشهد |
|---|---|---:|---|
| `soccer_club_grounds.glb` + `club_stand_bay.glb`, `club_team_bench.glb`, `club_scoreboard.glb`, `club_floodlight.glb` | `3dassets.dev` (`19143` Football/Soccer Club Grounds) | 274,456 (+ملحقات) | ملعب «مجمع أندية النخبة 3D» + لوحة النتائج + مدرجات إضافية |
| `club_training_corner.glb` | `3dassets.dev` (`19144` Football/Soccer Training Corner) | 66,856 | منطقة الإحماء والتدريب الجانبية خارج خط المرمى (أهداف صغيرة + سلم رشاقة + حواجز + حائط ركلات حرة + أقماع وعربة كرات) |
| `stadium_kit_assembled.glb` + `stadium_kit_press_box.glb`, `stadium_kit_video_ribbon.glb`, `stadium_kit_video_cube.glb`, `stadium_kit_tunnel.glb`, `stadium_kit_padded_wall.glb` | `3dassets.dev` (`22397` American Football Stadium Kit — باقة 87 نموذج) | 281,840 (+ملحقات) | ملعب «الاستاد العملاق (Stadium Kit 3D)» + مقصورة البث وشاشات الفيديو والأسوار المبطنة (مع إزالة معالم كرة القدم الأمريكية المتعارضة) |
| `polyfork_match_goal.glb` | `polyfork.dev` (`match-goal-a98b60.glb`) | 108,464 | مرمى المباراة الرئيسي بالشبكة مع دعم تغيير لون الشباك |
| `polyfork_floodlight.glb` | `polyfork.dev` (`floodlight-mast-4482be.glb`) | 80,016 | أربعة أبراج كشافات في أركان الملعب |
| `polyfork_tunnel.glb`, `polyfork_dugout.glb`, `polyfork_sub_bench.glb`, `polyfork_bleacher.glb`, `polyfork_clubhouse.glb` | `polyfork.dev` | 40,484 – 175,092 | نفق دخول اللاعبين + دكتا البدلاء والاحتياط + مدرجات + مبنى النادي |
| `vinish_trophy.glb`, `vinish_soccer_goal.glb`, `vinish_soccer_ball.glb` | `vinish.dev` (`vinish.dev/free-3d-models/sports`) | 22,536 – 664,404 | كأس البطولة على منصة جانبية بالملعب وأصول رياضية محلية جاهزة |
