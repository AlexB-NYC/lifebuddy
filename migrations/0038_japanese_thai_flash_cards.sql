-- Seed the primary user's Japanese and Thai decks with curated high-frequency words.
--
-- Japanese ranking source: University of Leeds Japanese Internet Corpus cleanup
-- at hingston/japanese commit 8590ae556bfdb69fdb967941cc4bf43f7f4c2902
-- (CC BY 2.5). Readings and English glosses are derived from JMdict/EDRDG.
--
-- Thai ranking source: the Thai National Corpus frequency data distributed with
-- PyThaiNLP. RTGS romanization is generated with PyThaiNLP. English glosses are
-- adapted from NECTEC LEXiTRON and shortened for these cards.
-- This product is created by the adaptation of LEXiTRON developed by NECTEC
-- (http://www.nectec.or.th/).
--
-- Each front is two lines: natural script, then romanization. Inserts are scoped
-- to user_id = 'default', preserve existing matching cards and snooze state, and
-- can be replayed without duplicating seeded fronts.

WITH japanese_seed (seed_rank, front, back) AS (
  VALUES
    (1, 'の
no', 'possessive/connecting particle; one; nominalizer'),
    (2, 'に
ni', 'at; in; to; for (particle)'),
    (3, 'は
wa', 'topic or contrast marker (particle)'),
    (4, 'て
te', 'links verb forms or clauses; -te form'),
    (5, 'を
o', 'direct-object or route marker (particle)'),
    (6, 'が
ga', 'subject marker; but (particle)'),
    (7, 'だ
da', 'to be; is (plain copula)'),
    (8, 'た
ta', 'past-tense or completed-action marker'),
    (9, 'する
suru', 'to do; to carry out; to perform; to cause to become'),
    (10, 'と
to', 'and; with; that; quotation/conditional marker'),
    (11, 'ます
masu', 'polite verb ending'),
    (12, 'で
de', 'at; in; by; with (particle); form of the copula'),
    (13, 'ない
nai', 'not; nonexistent; negative ending'),
    (14, 'いる
iru', 'to be (of animate objects); to exist; to stay; to be ...-ing'),
    (15, 'も
mo', 'also; too; even (particle)'),
    (16, 'ある
aru', 'to be; to exist; to live; to have'),
    (17, 'です
desu', 'to be; is (polite copula)'),
    (18, 'こと
koto', 'thing; matter; incident; occurrence'),
    (19, 'か
ka', 'question or alternative marker; or'),
    (20, 'なる
naru', 'to become; to get; to grow; to be'),
    (21, 'れる
reru', 'passive, potential, spontaneous, or honorific auxiliary'),
    (22, 'から
kara', 'from; since; because'),
    (23, 'ん
n', 'contracted の; not (negative ending)'),
    (24, 'よう
yoo', 'appearance; way; so that; it seems'),
    (25, 'いう
iu', 'to say; to utter; to declare; to name'),
    (26, 'う
u', 'volitional or conjectural verb ending; let''s; probably'),
    (27, '人
hito', 'man; person; human being; mankind'),
    (28, 'この
kono', 'this; these'),
    (29, 'という
to iu', 'called; named; that; saying'),
    (30, '思う
omou', 'to think; to consider; to believe; to reckon'),
    (31, 'その
sono', 'that; those'),
    (32, '的
teki', '-al; -ic; -like (suffix)'),
    (33, '年
nen', 'year; counter for years (e.g. of an era), grades (e.g. school); period of an apprentice''s contract (usu. ten years)'),
    (34, '日
hi', 'day; days; sun; sunshine'),
    (35, '私
watashi', 'I; me; private; personal'),
    (36, 'もの
mono', 'thing; object; person (depending on spelling)'),
    (37, 'や
ya', 'and; such things as; informal copula'),
    (38, 'ば
ba', 'if; when (conditional particle)'),
    (39, 'それ
sore', 'that; it; then; that point (in time)'),
    (40, '者
mono', 'person'),
    (41, 'できる
dekiru', 'to be able (in a position) to do; to be up to the task; to be ready; to be completed'),
    (42, 'これ
kore', 'this; this one; this person; now'),
    (43, '言う
iu', 'to say; to utter; to declare; to name'),
    (44, 'くる
kuru', 'to come (spatially or temporally); to approach; to arrive; to come back'),
    (45, '月
tsuki', 'moon; month'),
    (46, 'として
to shite', 'as; in the role of'),
    (47, 'さん
san', 'Mr.; Ms.; honorific suffix'),
    (48, 'まで
made', 'until; as far as; even'),
    (49, 'たい
tai', 'want to; would like to (auxiliary)'),
    (50, 'など
nado', 'and so on; such as; etc.'),
    (51, '中
naka', 'inside; interior; in; among'),
    (52, 'られる
rareru', 'passive, potential, spontaneous, or honorific auxiliary'),
    (53, 'お
o', 'honorific or polite prefix'),
    (54, 'ね
ne', 'right?; isn''t it?; sentence-ending particle'),
    (55, 'へ
e', 'to; toward; for (particle)'),
    (56, '見る
miru', 'to see; to look; to watch; to view'),
    (57, 'ため
tame', 'for; in order to; because of; benefit'),
    (58, 'てる
teru', 'contracted ている; be doing; have done'),
    (59, 'そう
soo', 'so; that way; seeming; reportedly'),
    (60, '日本
nihon', 'Japan'),
    (61, 'おる
oru', 'to be (animate); to be; to exist; to be ..ing'),
    (62, '一
ichi', 'one; best; first; foremost'),
    (63, 'ので
node', 'because; since'),
    (64, 'いく
iku', 'to go; to move (in a direction or towards a specific location); to head (towards); to be transported (towards)'),
    (65, 'だけ
dake', 'only; just; as much as'),
    (66, '何
nan', 'what; how many; many; a lot of'),
    (67, 'よ
yo', 'emphasis or new-information particle'),
    (68, '自分
jibun', 'myself; yourself; oneself; himself'),
    (69, 'しまう
shimau', 'to finish; to stop; to end; to put an end to'),
    (70, 'について
ni tsuite', 'about; concerning; regarding'),
    (71, '方
hou', 'direction; way; side; area (in a particular direction)'),
    (72, '時
ji', 'hour; o''clock; (specified) time; when ...'),
    (73, 'ぬ
nu', 'not; negative auxiliary'),
    (74, '問題
mondai', 'question (e.g. on a test); problem; problem (e.g. societal, political); question'),
    (75, '考える
kangaeru', 'to think (about, of); to think over; to ponder; to contemplate'),
    (76, 'せる
seru', 'causative or honorific auxiliary'),
    (77, 'また
mata', 'again; once more; once again; another time'),
    (78, '今
ima', 'now; the present time; just now; soon'),
    (79, 'みる
miru', 'to see; to try doing'),
    (80, 'でも
demo', 'but; however; even; or something'),
    (81, 'やる
yaru', 'to do; to undertake; to perform; to play (a game)'),
    (82, 'わけ
wake', 'reason; cause; meaning; circumstances'),
    (83, 'ござる
gozaru', 'to be'),
    (84, 'たち
tachi', 'plural suffix, especially for people and animals'),
    (85, 'ところ
tokoro', 'place; spot; scene; site'),
    (86, 'さ
sa', '-ness; emphasis (suffix/particle)'),
    (87, 'いい
ii', 'good; excellent; fine; nice'),
    (88, 'って
tte', 'quoting/topic particle; I heard that'),
    (89, '前
mae', 'in front (of); before (e.g. a building); before; earlier'),
    (90, '第
dai', 'prefix for forming ordinal numbers'),
    (91, 'たり
tari', 'doing things such as; repeated-action ending'),
    (92, '性
sei', 'nature (of a person); sex; gender'),
    (93, '行く
iku', 'to go; to move (in a direction or towards a specific location); to head (towards); to be transported (towards)'),
    (94, 'より
yori', 'than; from'),
    (95, 'そして
soshite', 'and; and then; thus; and now'),
    (96, 'けど
kedo', 'but; although; however'),
    (97, 'どう
dou', 'how; in what way; how about'),
    (98, '出る
deru', 'to leave; to exit; to go out; to come out'),
    (99, '時間
jikan', 'time; hour; period; class'),
    (100, '会
kai', 'meeting; assembly; party; gathering'),
    (101, '書く
kaku', 'to write; to compose; to pen; to draw'),
    (102, '円
en', 'yen (Japanese monetary unit); circle'),
    (103, '二
ni', 'two'),
    (104, 'し
shi', 'and; besides; because (conjunctive particle)'),
    (105, '場合
baai', 'case; situation'),
    (106, '持つ
motsu', 'to hold (in one''s hand); to take; to carry; to possess'),
    (107, '必要
hitsuyou', 'necessary; needed; essential; indispensable'),
    (108, '情報
jouhou', 'information; news; intelligence; advices'),
    (109, 'しかし
shikashi', 'however; but'),
    (110, 'とき
toki', 'time; hour; moment; occasion'),
    (111, 'コメント
komento', 'comment; (blog) comment'),
    (112, '化
ka', 'action of making something; -ification'),
    (113, '上
ue', 'above; up; over; elder (e.g. daughter)'),
    (114, '事
koto', 'thing; matter; incident; occurrence'),
    (115, '使う
tsukau', 'to use (a thing, method, etc.); to make use of; to put to use; to use (a person, animal, puppet, etc.)'),
    (116, '行う
okonau', 'to perform; to do; to conduct oneself; to carry out'),
    (117, 'な
na', 'sentence-ending/prohibitive particle; adjective linker'),
    (118, 'ご
go', 'honorific or polite prefix'),
    (119, '話
hanashi', 'talk; speech; chat; conversation'),
    (120, 'くれる
kureru', 'to give; to let (one) have; to do for one; to take the trouble to do'),
    (121, 'ながら
nagara', 'while; although'),
    (122, 'よい
yoi', 'good; excellent; fine; nice'),
    (123, '本
hon', 'book; volume; script; this'),
    (124, 'じゃ
ja', 'then; well; colloquial form of では'),
    (125, 'ここ
koko', 'here; this place; this point; now'),
    (126, '分
bun', 'part; portion; share; amount'),
    (127, '十
juu', 'ten; ten years of age'),
    (128, '目
me', 'eye; eyeball; eyesight; sight'),
    (129, '多い
ooi', 'many; numerous; a lot; large amount of'),
    (130, '知る
shiru', 'to be aware of; to know; to be conscious of; to cognize'),
    (131, '今日
kyou', 'today; this day; these days; recently'),
    (132, '良い
yoi', 'good; excellent; fine; nice'),
    (133, '関係
kankei', 'relation; relationship; connection; participation'),
    (134, '委員
iin', 'committee member'),
    (135, '後
ato', 'behind; rear; after; later'),
    (136, '家
ie', 'house; residence; dwelling; family'),
    (137, '聞く
kiku', 'to hear; to listen (e.g. to music); to ask; to enquire'),
    (138, '世界
sekai', 'the world; society; the universe; sphere'),
    (139, '気
ki', 'spirit; mind; heart; nature'),
    (140, '点
ten', 'dot; spot; point; speck'),
    (141, '万
man', '10,000; ten thousand; myriad; everything'),
    (142, 'べし
beshi', 'shall; should; must'),
    (143, 'もう
moo', 'now; soon; shortly; before long'),
    (144, 'わかる
wakaru', 'to understand; to comprehend; to grasp; to see'),
    (145, 'バック
bakku', 'back; backing; going backwards; reversing'),
    (146, '社会
shakai', 'society; public; community; the world'),
    (147, '読む
yomu', 'to read; to count; to guess; to predict'),
    (148, '入る
hairu', 'to enter; to go into; to break into; to join'),
    (149, '来る
kuru', 'to come (spatially or temporally); to approach; to arrive; to come back'),
    (150, 'トラック
torakku', 'truck; lorry; track (running, CD, etc.); track events'),
    (151, '仕事
shigoto', 'work; job; labor; labour'),
    (152, '同じ
onaji', 'same; identical; equal; uniform'),
    (153, '数
suu', 'several; a number of; quantity; amount'),
    (154, '記事
kiji', 'article; news story; report; account'),
    (155, 'いただく
itadaku', 'to receive; to get; to accept; to take'),
    (156, '彼
kare', 'he; him; boyfriend'),
    (157, '大
oo', 'large; big; great; major'),
    (158, '国
kuni', 'country; state; region; national government'),
    (159, '等
tou', 'class; order; rank; et cetera'),
    (160, 'くださる
kudasaru', 'to give; to confer; to bestow; to kindly do for one'),
    (161, '回
kai', 'counter for occurrences; a time; an instance; inning (baseball)'),
    (162, '三
san', 'three; tri-'),
    (163, '君
kimi', 'you; buddy; pal; monarch'),
    (164, '法
hou', 'law; act; principle; method'),
    (165, '意味
imi', 'meaning; significance; sense'),
    (166, '力
chikara', 'force; strength; might; vigour'),
    (167, '以上
ijou', 'not less than; ... and over; ... and above; ... and upwards'),
    (168, '会社
kaisha', 'company; corporation; workplace'),
    (169, 'よる
yoru', 'to be due to; to be caused by; to depend on; to turn on'),
    (170, 'ほど
hodo', 'extent; degree; measure; limit'),
    (171, 'そんな
sonna', 'such; that sort of; that kind of; like that'),
    (172, '人間
ningen', 'human being; human; person; man'),
    (173, '現在
genzai', 'now; current; present; present time'),
    (174, '作る
tsukuru', 'to make; to produce; to manufacture; to build'),
    (175, '企業
kigyou', 'enterprise; business; company; corporation'),
    (176, '氏
shi', 'Mr; Mrs; Ms; Miss'),
    (177, 'ちょっと
chotto', 'a little; a bit; slightly; just a minute'),
    (178, '間
ma', 'time; pause; space; room'),
    (179, '可能
kanou', 'possible; potential; practicable; feasible'),
    (180, '感じる
kanjiru', 'to feel; to sense; to experience'),
    (181, '出す
dasu', 'to take out; to get out; to put out; to reveal'),
    (182, '研究
kenkyuu', 'study; research; investigation'),
    (183, '投稿
toukou', 'contribution (to a newspaper, magazine, etc.); submission; post (on a blog, social media, etc.)'),
    (184, '他
hoka', 'other (place, thing, person); the rest; outside; beyond'),
    (185, 'アメリカ
amerika', 'America; United States of America'),
    (186, 'しれる
shireru', 'to become known; to come to light; to be discovered; to be known'),
    (187, 'リンク
rinku', 'link; directory entry; rink'),
    (188, '今回
konkai', 'this time; now'),
    (189, 'いたす
itasu', 'to do'),
    (190, '高い
takai', 'high; tall; expensive; high-priced'),
    (191, 'す
su', 'to do; to make; be (classical/colloquial ending)'),
    (192, '次
tsugi', 'next; following; subsequent; stage'),
    (193, 'ら
ra', 'plural or approximation suffix'),
    (194, '言葉
kotoba', 'language; dialect; word; words'),
    (195, 'おく
oku', 'to put; to place; to leave (behind); to establish (an organization, a facility, a position, etc.)'),
    (196, '僕
boku', 'I; me; you; manservant'),
    (197, '出来る
dekiru', 'to be able (in a position) to do; to be up to the task; to be ready; to be completed'),
    (198, '受ける
ukeru', 'to receive; to get; to catch (e.g. a ball); to be struck by (wind, waves, sunlight, etc.)'),
    (199, '経済
keizai', 'economy; economics; finance; (one''s) finances'),
    (200, 'あなた
anata', 'you; dear; honey'),
    (201, '手
te', 'hand; arm; forepaw; foreleg'),
    (202, 'もらう
morau', 'to receive; to take; to accept; to get somebody to do something'),
    (203, 'そこ
soko', 'there (place relatively near listener); there (place just mentioned); that place; then (of some incident just spoken of)'),
    (204, '最近
saikin', 'recently; lately; these days; nowadays'),
    (205, '結果
kekka', 'result; consequence; outcome; effect'),
    (206, '買う
kau', 'to buy; to purchase; to value; to have a high opinion'),
    (207, '度
do', 'degree (angle, temperature, scale, etc.); counter for occurrences; strength (of glasses); glasses prescription'),
    (208, 'しか
shika', 'only; nothing but'),
    (209, '違う
chigau', 'to differ (from); to vary; to not be in the usual condition; to not match the correct (answer, etc.)'),
    (210, '映画
eiga', 'movie; film'),
    (211, '先生
sensei', 'teacher; instructor; master; sensei'),
    (212, '生活
seikatsu', 'living; life (one''s daily existence); livelihood'),
    (213, 'にる
niru', 'to boil; to simmer; to stew; to seethe'),
    (214, '金
kin', 'gold (Au); golden (color); gold (medal, cup); valuable'),
    (215, '時代
jidai', 'period; epoch; era; age'),
    (216, '政府
seifu', 'government; administration'),
    (217, '非常
hijou', 'emergency; extraordinary; unusual'),
    (218, '得る
eru', 'to get; to earn; to acquire; to procure'),
    (219, '御
go', 'honorific/polite/humble prefix; honorific suffix'),
    (220, '店
mise', 'store; shop; establishment; restaurant'),
    (221, 'くらい
kurai', 'approximately; about; around; or so'),
    (222, 'まだ
mada', 'still; as yet; only; (not) yet'),
    (223, '内容
naiyou', 'contents; content; substance; matter'),
    (224, '心
kokoro', 'mind; heart; spirit; the meaning of a phrase (riddle, etc.)'),
    (225, '説明
setsumei', 'explanation; exposition'),
    (226, '写真
shashin', 'photograph; photo; picture; snapshot'),
    (227, 'ただ
tada', 'ordinary; common; usual; free of charge'),
    (228, 'サイト
saito', 'site (usu. website); sight; payable on sight'),
    (229, '教育
kyouiku', 'education; schooling; training; instruction'),
    (230, '女性
josei', 'woman; female; feminine gender'),
    (231, '子供
kodomo', 'child'),
    (232, '方法
houhou', 'method; process; manner; way'),
    (233, '大きい
ookii', 'big; large; great; loud'),
    (234, 'あるいは
aruiha', 'or; either ... or; maybe; perhaps'),
    (235, '名
na', 'name; given name; title; fame'),
    (236, '利用
riyou', 'use; utilization; utilisation; application'),
    (237, 'さらに
sarani', 'furthermore; again; after all; more and more'),
    (238, '少し
sukoshi', 'small quantity; little; few; something'),
    (239, '紹介
shoukai', 'introduction; presentation; referral; listing'),
    (240, '技術
gijutsu', 'technology; engineering; technique; skill'),
    (241, 'いろいろ
iroiro', 'various; all sorts of; variety of; various colors (colours)'),
    (242, 'なんて
nante', 'things like; something like; someone like; such a thing as'),
    (243, '名前
namae', 'name; given name; first name'),
    (244, '参加
sanka', 'participation; joining; entry; adherence'),
    (245, 'らしい
rashii', 'seeming ...; appearing ...; -ish; like a ...'),
    (246, '分かる
wakaru', 'to understand; to comprehend; to grasp; to see'),
    (247, '大きな
ookina', 'big; large; great'),
    (248, '食べる
taberu', 'to eat; to live on (e.g. a salary); to live off; to subsist on'),
    (249, '感じ
kanji', 'feeling; sense; impression'),
    (250, 'やはり
yahari', 'as expected; sure enough; just as one thought; after all (is said and done)'),
    (251, 'く
ku', 'adverbial ending for i-adjectives; clause-forming suffix'),
    (252, 'うち
uchi', 'inside; within; while (e.g. one is young); during'),
    (253, '入れる
ireru', 'to put in; to let in; to take in; to bring in'),
    (254, '見える
mieru', 'to be seen; to be in sight; to look; to seem'),
    (255, 'どの
dono', 'which; what (way)'),
    (256, '活動
katsudou', 'activity (of a person, organization, animal, volcano, etc.); action; movie (esp. during the silent movie period)'),
    (257, '東京
toukyou', 'Tokyo'),
    (258, '好き
suki', 'liked; well-liked; favourite; favorite'),
    (259, 'どこ
doko', 'where; what place; how much (long, far); what extent'),
    (260, 'かなり
kanari', 'considerably; fairly; quite'),
    (261, 'こんな
konna', 'this sort of; this kind of; like this; such'),
    (262, '状況
joukyou', 'state of affairs (around you); situation; circumstances'),
    (263, '五
go', 'five'),
    (264, '新しい
atarashii', 'new; novel; fresh; recent'),
    (265, '無い
nai', 'nonexistent; not being (there); unowned; not had'),
    (266, '強い
tsuyoi', 'strong; potent; competent; domineering'),
    (267, '管理
kanri', 'control; management (e.g. of a business)'),
    (268, '特に
tokuni', 'particularly; especially; in particular; expressly'),
    (269, '環境
kankyou', 'environment; circumstance'),
    (270, 'ページ
peeji', 'page'),
    (271, '地域
chiiki', 'area; region'),
    (272, '始める
hajimeru', 'to start; to begin; to commence; to initiate'),
    (273, '悪い
warui', 'bad; poor; undesirable; poor (quality)'),
    (274, '実際
jissai', 'reality; actuality; truth; fact'),
    (275, '中国
chuugoku', 'China; central part of a country; main region'),
    (276, '市
shi', 'city'),
    (277, '先
saki', 'point; tip; end; nozzle'),
    (278, '誰
dare', 'who'),
    (279, '個人
kojin', 'individual; private person; personal; private'),
    (280, '意見
iken', 'opinion; view; comment'),
    (281, '状態
joutai', 'state; condition; situation; appearance'),
    (282, '歳
toshi', 'year; age; years; past one''s prime'),
    (283, '大学
daigaku', 'university; college; the Great Learning (one of the Four Books)'),
    (284, '多く
ooku', 'many; much; plenty; a lot'),
    (285, '物
mono', 'thing; object; article; stuff'),
    (286, '存在
sonzai', 'existence; being'),
    (287, '最後
saigo', 'end; conclusion; last; final'),
    (288, '終わる
owaru', 'to end; to come to an end; to close; to finish'),
    (289, '笑
warai', 'laugh; laughter; smile; sneer'),
    (290, 'つく
tsuku', 'to be attached; to be connected with; to adhere; to stick'),
    (291, 'システム
shisutemu', 'system'),
    (292, 'すべて
subete', 'everything; all; the whole; entirely'),
    (293, '彼女
kanojo', 'she; her; girlfriend'),
    (294, '理解
rikai', 'understanding; comprehension; appreciation; sympathy'),
    (295, '学校
gakkou', 'school'),
    (296, '部分
bubun', 'portion; section; part'),
    (297, 'とても
totemo', 'very; awfully; exceedingly; (not) at all'),
    (298, '電話
denwa', 'telephone call; phone call; telephone (device); phone'),
    (299, '用
you', 'business; task; errand; engagement'),
    (300, '部
bu', 'department (in an organization); division; bureau; club'),
    (301, '県
ken', 'prefecture (Japan); county (China, Taiwan, Norway, etc.); department (France); province (Italy, Spain, etc.)'),
    (302, '日記
nikki', 'diary; journal'),
    (303, 'メール
meeru', 'email; mail (usu. in compound words); post; message (sent over a chat application)'),
    (304, 'いける
ikeru', 'to arrange (flowers); to plant; living; live'),
    (305, '制度
seido', 'system; institution; organization; organisation'),
    (306, '続ける
tsuzukeru', 'to continue; to keep up; to keep on'),
    (307, '使用
shiyou', 'use; application; employment; utilization'),
    (308, 'スる
suru', 'to pickpocket; to steal'),
    (309, '事業
jigyou', 'project; enterprise; business; industry'),
    (310, '四
yon', 'four'),
    (311, '固定
kotei', 'fixing (in place); being fixed (in place); securing; anchoring'),
    (312, '調査
chousa', 'investigation; examination; inquiry; enquiry'),
    (313, '変わる
kawaru', 'to change; to be transformed; to be altered; to vary'),
    (314, '続く
tsuzuku', 'to continue; to last; to go on; to continue (without a break)'),
    (315, '基本
kihon', 'basics; fundamentals; basis; foundation'),
    (316, 'もちろん
mochiron', 'of course; certainly; naturally'),
    (317, '関連
kanren', 'relation; connection; relevance'),
    (318, '一般
ippan', 'general; universal; ordinary; average'),
    (319, 'あと
ato', 'behind; rear; after; later'),
    (320, '開発
kaihatsu', 'development; exploitation'),
    (321, 'あの
ano', 'say; well; um; er'),
    (322, '音楽
ongaku', 'music'),
    (323, '一番
ichiban', 'number one; first; first place; best'),
    (324, '内
uchi', 'inside; within; while (e.g. one is young); during'),
    (325, '作品
sakuhin', 'work (e.g. book, film, composition, etc.); opus; performance; production'),
    (326, '側
gawa', 'side (of something, or taking someone''s side); part; (watch) case'),
    (327, '重要
juuyou', 'important; momentous; essential; principal'),
    (328, 'とる
toru', 'to be ...-ing'),
    (329, '最初
saisho', 'beginning; outset; first; onset'),
    (330, '様
you', 'appearing ...; looking ...; way to ...; method of ...ing'),
    (331, '達
dachi', 'friend'),
    (332, '国民
kokumin', 'people (of a country); nation; citizen; national'),
    (333, 'サービス
saabisu', 'service; help; assistance; care'),
    (334, 'もっと
motto', '(some) more; even more; longer; further'),
    (335, 'こちら
kochira', 'this way; this direction; here; this (one)'),
    (336, 'かける
kakeru', 'to hang up (e.g. a coat, a picture on the wall); to let hang; to suspend (from); to hoist (e.g. sail)'),
    (337, '水
mizu', 'water (esp. cool, fresh water, e.g. drinking water); fluid (esp. in an animal tissue); liquid; flood'),
    (338, '新
shin', 'new; neo-; newness; novelty'),
    (339, 'つける
tsukeru', 'to attach; to join; to add; to append'),
    (340, '事件
jiken', 'event; affair; incident; case'),
    (341, '英語
eigo', 'English (language)'),
    (342, '所
tokoro', 'place; spot; scene; site'),
    (343, '質問
shitsumon', 'question; inquiry; enquiry'),
    (344, '形
katachi', 'form; shape; figure; visage'),
    (345, 'ほとんど
hotondo', 'mostly; nearly; practically; well-nigh'),
    (346, 'ふう
fuu', 'phew; whew; huff; whoo'),
    (347, '男
otoko', 'man; male; fellow; guy'),
    (348, 'はず
hazu', 'should (be); bound (to be); expected (to be); must (be)'),
    (349, 'まず
mazu', 'first (of all); firstly; to begin with; before anything else'),
    (350, '約
yaku', 'approximately; about; promise; appointment'),
    (351, 'こう
kou', 'in this way; thus; such; uh...'),
    (352, '主義
shugi', 'doctrine; rule; principle; -ism'),
    (353, '下
shita', 'below; down; under; younger (e.g. daughter)'),
    (354, '場
ba', 'place; spot; space; field'),
    (355, 'ちゃん
chan', 'father'),
    (356, '理由
riyuu', 'reason; pretext; motive'),
    (357, '書
sho', 'book; document; calligraphy (esp. Chinese); penmanship'),
    (358, '社
sha', 'company; association; society; regional Chinese god of the earth (or a village built in its honour)'),
    (359, '場所
basho', 'place; location; spot; position'),
    (360, '機能
kinou', 'function; facility; faculty; feature'),
    (361, '米
bei', '(United States of) America; USA'),
    (362, '労働
roudou', 'manual labor; manual labour; toil; work'),
    (363, '車
kuruma', 'car; automobile; vehicle; wheel'),
    (364, '相手
aite', 'companion; partner; company; other party'),
    (365, '国際
kokusai', 'international; diplomatic intercourse'),
    (366, '自身
jishin', '(one''s) self; oneself'),
    (367, '声
koe', 'voice; singing (of a bird); chirping (of an insect); hoot'),
    (368, '取る
toru', 'to take; to pick up; to grab; to catch'),
    (369, '計画
keikaku', 'plan; project; schedule; scheme'),
    (370, 'かかる
kakaru', 'to take (a resource, e.g. time or money); to hang; to come into view; to arrive'),
    (371, 'ほう
hoo', 'direction; side; option; way'),
    (372, '政治
seiji', 'politics; government'),
    (373, '別
betsu', 'distinction; difference; discrimination; separate'),
    (374, 'ばかり
bakari', 'only; merely; nothing but; no more than'),
    (375, '系
kei', 'system; lineage; group; corollary'),
    (376, '感
kan', 'feeling; sensation; emotion; admiration'),
    (377, '億
oku', '10^8; 100,000,000; hundred million'),
    (378, '頃
koro', '(approximate) time; around; about; toward'),
    (379, '号
gou', 'number; edition; make; model'),
    (380, '長
choo', 'chief; head; leader; long'),
    (381, '今後
kongo', 'from now on; hereafter'),
    (382, 'つまり
tsumari', 'that is to say; that is; in other words; I mean'),
    (383, '呼ぶ
yobu', 'to call out (to); to call; to invoke; to summon (a doctor, etc.)'),
    (384, 'まま
mama', 'as it is; as one likes; because; as'),
    (385, '下さる
kudasaru', 'to give; to confer; to bestow; to kindly do for one'),
    (386, '文化
bunka', 'culture; civilization; civilisation; Bunka era (1804.2.11-1818.4.22)'),
    (387, '体
karada', 'body; torso; trunk; build'),
    (388, '与える
ataeru', 'to give (esp. to someone of lower status); to bestow; to grant; to confer'),
    (389, 'こ
ko', 'counter for articles; counter for military units; individual'),
    (390, 'ちゃう
chau', 'to do completely; to do accidentally; to do without meaning to; to happen to do'),
    (391, '大変
taihen', 'very; greatly; terribly; awfully'),
    (392, '評価
hyouka', 'valuation; appraisal; evaluation; assessment'),
    (393, '百
hyaku', '100; hundred'),
    (394, 'やすい
yasui', 'easy; likely to ...; have a tendency to ...; easy to ...'),
    (395, '対応
taiou', 'correspondence (to); equivalence; suitability; coordination'),
    (396, '求める
motomeru', 'to want; to wish for; to request; to demand'),
    (397, '権
ken', 'right (to do something); authority; power'),
    (398, '頭
atama', 'head; hair (on one''s head); mind; brains'),
    (399, 'あまり
amari', 'remainder; remnant; rest; balance'),
    (400, '子
ko', 'child; young (animal); young woman; young geisha'),
    (401, '自由
jiyuu', 'freedom; liberty'),
    (402, 'すぎる
sugiru', 'to pass through; to pass by; to go beyond; to pass (of time)'),
    (403, '昨日
kinou', 'yesterday'),
    (404, 'みたい
mitai', '-like; sort of; similar to; resembling'),
    (405, 'すぐ
sugu', 'immediately; at once; right away; directly'),
    (406, '戻る
modoru', 'to turn back (e.g. half-way); to return; to go back; to recover (e.g. something lost)'),
    (407, '歴史
rekishi', 'history'),
    (408, '全体
zentai', 'whole; entirety; whatever (is the matter)'),
    (409, '長い
nagai', 'long (distance, length); long (time); protracted; prolonged'),
    (410, '少ない
sukunai', 'few; a little; scarce; insufficient'),
    (411, '気持ち
kimochi', 'feeling; sensation; mood; state of mind'),
    (412, '報告
houkoku', 'report; information'),
    (413, '程度
teido', 'degree; amount; grade; standard'),
    (414, '元
moto', 'origin; source; base; basis'),
    (415, '人々
hitobito', 'people; men and women; each person; everybody'),
    (416, '予定
yotei', 'plans; arrangement; schedule; program'),
    (417, '代表
daihyou', 'representative; representation; delegation; type'),
    (418, '経験
keiken', 'experience'),
    (419, '型
kata', 'model; type (e.g. of machine, goods, etc.); type; style'),
    (420, '員
in', 'member'),
    (421, 'ネット
netto', 'network; Internet; net (hair, netball, etc.)'),
    (422, '以外
igai', 'with the exception of; excepting'),
    (423, 'なぁ
naa', 'hey; say; look'),
    (424, '今年
kotoshi', 'this year'),
    (425, '価格
kakaku', 'price; value; cost'),
    (426, '投資
toushi', 'investment'),
    (427, '経営
keiei', 'management; administration; operation; running (business)'),
    (428, '早い
hayai', 'fast; quick; hasty; brisk'),
    (429, 'ニュース
nyuusu', 'news'),
    (430, '帰る
kaeru', 'to return; to come home; to go home; to go back'),
    (431, 'それぞれ
sorezore', 'each; respectively'),
    (432, '自然
shizen', 'nature; natural; spontaneous; automatic'),
    (433, '商品
shouhin', 'commodity; article of commerce; goods; stock'),
    (434, 'なかなか
nakanaka', 'very; considerably; easily; readily'),
    (435, '発表
happyou', 'announcement; publication; presenting; statement'),
    (436, '教える
oshieru', 'to teach; to instruct; to tell; to inform'),
    (437, '目的
mokuteki', 'purpose; goal; aim; objective'),
    (438, '影響
eikyou', 'influence; effect; to influence; to affect'),
    (439, '地方
chihou', 'district; region; area; locality'),
    (440, '生きる
ikiru', 'to live; to exist; to make a living; to subsist'),
    (441, 'テレビ
terebi', 'television; TV; TV program; TV programme'),
    (442, '一緒
issho', 'together; at the same time; same; identical'),
    (443, '面
men', 'face; mask; face guard; (in kendo) striking the head'),
    (444, '顔
kao', 'face; visage; look; expression'),
    (445, '選手
senshu', 'player (sports); athlete; team member'),
    (446, '楽しい
tanoshii', 'enjoyable; fun; pleasant; happy'),
    (447, '道
michi', 'road; path; street; lane'),
    (448, 'けれど
keredo', 'but; however; although'),
    (449, 'みんな
minna', 'everyone; everybody; all; everything'),
    (450, '子ども
kodomo', 'child'),
    (451, '確か
tashika', 'sure; certain; positive; definite'),
    (452, 'でる
deru', 'to leave; to exit; to go out; to come out'),
    (453, '千
sen', '1,000; thousand'),
    (454, '確認
kakunin', 'confirmation; verification; validation; review'),
    (455, 'ありがとう
arigatou', 'thank you; thanks'),
    (456, '夜
yoru', 'evening; night; dinner'),
    (457, '例えば
tatoeba', 'for example; for instance; e.g.'),
    (458, '中心
chuushin', 'center; centre; middle; heart'),
    (459, '市場
shijou', 'market (financial, stock, domestic, etc.); marketplace; exchange; (street) market'),
    (460, '音
oto', 'sound; noise; report; note'),
    (461, '提供
teikyou', 'offer; tender; providing; supplying'),
    (462, '事実
jijitsu', 'fact; truth; reality'),
    (463, '地
chi', 'earth; ground; land; soil'),
    (464, '簡単
kantan', 'simple; easy; uncomplicated; brief'),
    (465, '面白い
omoshiroi', 'interesting; fascinating; intriguing; enthralling'),
    (466, '朝
asa', 'morning; breakfast; next morning'),
    (467, '版
han', 'edition; version; printing; impression'),
    (468, '学
gaku', 'learning; scholarship; study; erudition'),
    (469, 'なぜ
naze', 'why; how'),
    (470, '当然
touzen', 'natural; right; proper; just'),
    (471, '以下
ika', 'not exceeding; and downward; ... and below; below (e.g. standard)'),
    (472, '責任
sekinin', 'duty; responsibility (incl. supervision of staff); liability; onus'),
    (473, '六
roku', 'six'),
    (474, 'ゲーム
geemu', 'game'),
    (475, '議論
giron', 'argument; discussion; dispute; controversy'),
    (476, '以前
izen', 'ago; since; before; previous'),
    (477, '位
i', 'rank; position; about; approximately'),
    (478, 'データ
deeta', 'data; datum'),
    (479, '示す
shimesu', 'to (take out and) show; to demonstrate; to tell; to exemplify'),
    (480, '判断
handan', 'judgment; judgement; decision; conclusion'),
    (481, '例
rei', 'custom; practice; habit; usual'),
    (482, '専門
senmon', 'speciality; specialty; subject of study; expert'),
    (483, '家族
kazoku', 'family; members of a family'),
    (484, 'しかも
shikamo', 'moreover; furthermore; nevertheless; and yet'),
    (485, '初めて
hajimete', 'for the first time; only after ... is it ...; only when ... do you ...'),
    (486, '勉強
benkyou', 'study; diligence; discount; reduction'),
    (487, '申し上げる
moushiageru', 'to say; to tell; to state; to express'),
    (488, '話す
hanasu', 'to talk; to speak; to converse; to chat'),
    (489, 'もつ
motsu', 'entrails; giblets; guts; internal organs'),
    (490, '期待
kitai', 'expectation; anticipation; hope; promising'),
    (491, '難しい
muzukashii', 'difficult; hard; troublesome; complicated'),
    (492, 'いま
ima', 'now; the present time; just now; soon'),
    (493, '全く
mattaku', 'really; truly; entirely; completely'),
    (494, '韓国
kankoku', 'South Korea; Republic of Korea; Korean Empire (1897-1910)'),
    (495, '外
soto', 'outside; exterior; the open (air); other place'),
    (496, 'たくさん
takusan', 'a lot; lots; plenty; many'),
    (497, '効果
kouka', 'effect; effectiveness; efficacy; result'),
    (498, '検討
kentou', 'consideration; examination; investigation; study'),
    (499, '各
kaku', 'each; every; all'),
    (500, '普通
futsuu', 'normal; ordinary; regular; usual'),
    (501, '組織
soshiki', 'organization; organisation; formation; structure'),
    (502, '政策
seisaku', 'political measures; policy'),
    (503, '町
machi', 'town; block; neighbourhood; neighborhood'),
    (504, '行動
koudou', 'action; conduct; behaviour; behavior'),
    (505, '年間
nenkan', '(period of) a year; during an era'),
    (506, 'こそ
koso', 'it is ... that ...; precisely; in particular; definitely'),
    (507, '置く
oku', 'to put; to place; to leave (behind); to establish (an organization, a facility, a position, etc.)'),
    (508, '率
ritsu', 'rate; ratio; proportion; percentage'),
    (509, '当時
touji', 'at that time; in those days'),
    (510, '学生
gakusei', 'student (esp. a university student)'),
    (511, '飲む
nomu', 'to drink; to gulp; to swallow; to take (medicine)'),
    (512, '海
umi', 'sea; ocean; waters'),
    (513, 'よく
yoku', 'nicely; properly; well; skillfully'),
    (514, '販売
hanbai', 'sales; selling; marketing'),
    (515, 'どんな
donna', 'what kind of; what sort of; what; no matter what (kind of)'),
    (516, 'つつ
tsutsu', 'while; even though; despite'),
    (517, '購入
kounyuu', 'purchase; buy'),
    (518, '科学
kagaku', 'science'),
    (519, '監督
kantoku', 'supervision; control; superintendence; direction'),
    (520, '意識
ishiki', 'consciousness; becoming aware (of); awareness; sense'),
    (521, '認める
mitomeru', 'to recognize; to recognise; to observe; to notice'),
    (522, '欲しい
hoshii', 'wanted; wished for; in need of; desired'),
    (523, '九
kyuu', 'nine'),
    (524, 'わ
wa', 'sentence-ending particle expressing emotion or emphasis'),
    (525, '通り
toori', 'avenue; street; way; road'),
    (526, 'とも
tomo', 'together with; same; both; all'),
    (527, '立つ
tatsu', 'to stand; to rise; to stand up; to find oneself (e.g. in a difficult position)'),
    (528, '生産
seisan', 'production; manufacture'),
    (529, '表現
hyougen', 'expression; presentation; representation; notation'),
    (530, '戦争
sensou', 'war; fighting; fierce competition'),
    (531, 'ねる
neru', 'to sleep (lying down); to go to bed; to lie in bed; to lie down'),
    (532, '参考
sankou', 'reference; consultation'),
    (533, '始まる
hajimaru', 'to begin; to start; to commence; to happen (again)'),
    (534, '決定
kettei', 'decision; determination'),
    (535, 'まあ
maa', 'just (e.g. "just wait here"); come now; now, now; tolerably'),
    (536, 'ぐらい
gurai', 'approximately; about; around; or so'),
    (537, '曲
kyoku', 'composition; piece of music; song; track (on a record)'),
    (538, '同
dou', 'the same; the said; likewise'),
    (539, 'やっぱり
yappari', 'as expected; sure enough; just as one thought; after all (is said and done)'),
    (540, '法律
houritsu', 'law'),
    (541, '機関
kikan', 'engine; agency; organisation; organization'),
    (542, '開く
hiraku', 'to open; to undo; to unseal; to unpack'),
    (543, 'ビジネス
bijinesu', 'business'),
    (544, 'さて
sate', 'well; now; then'),
    (545, '対象
taishou', 'target; object (of worship, study, etc.); subject (of taxation, etc.)'),
    (546, 'チーム
chiimu', 'team'),
    (547, '現実
genjitsu', 'reality; actuality; hard fact'),
    (548, '進む
susumu', 'to advance; to go forward; to precede; to go ahead (of)'),
    (549, '対策
taisaku', 'measure; step; countermeasure; counterplan'),
    (550, '作業
sagyou', 'work; operation; manufacturing; fatigue duty'),
    (551, 'すごい
sugoi', 'terrible; dreadful; amazing (e.g. of strength); great (e.g. of skills)'),
    (552, '価値
kachi', 'value; worth; merit'),
    (553, 'テーマ
teema', 'theme; topic; subject matter; motif'),
    (554, '含む
fukumu', 'to contain; to comprise; to have; to hold'),
    (555, '一部
ichibu', 'one part; one portion; one section; some'),
    (556, '語
go', 'language; word'),
    (557, '決める
kimeru', 'to decide; to choose; to determine; to make up one''s mind'),
    (558, '姿
sugata', 'figure; form; shape; appearance'),
    (559, '新聞
shinbun', 'newspaper'),
    (560, '一方
ippou', 'one (esp. of two); the other; one way; the other way'),
    (561, '風
kaze', 'wind; breeze; draught; draft'),
    (562, '八
hachi', 'eight'),
    (563, '際
sai', 'on the occasion of; circumstances; juncture'),
    (564, '考え
kangae', 'thinking; thought; view; opinion'),
    (565, '残る
nokoru', 'to remain; to be left'),
    (566, '論
ron', 'argument; discussion; dispute; controversy'),
    (567, 'のみ
nomi', 'only; nothing but'),
    (568, '全て
subete', 'everything; all; the whole; entirely'),
    (569, '及び
oyobi', 'and; as well as'),
    (570, '大臣
daijin', 'cabinet minister'),
    (571, '神
kami', 'god; deity; divinity; spirit'),
    (572, '国家
kokka', 'state; country; nation'),
    (573, '件
ken', 'matter; affair; case; item'),
    (574, '語る
kataru', 'to talk about; to speak of; to tell; to narrate'),
    (575, '毎日
mainichi', 'every day'),
    (576, '俺
ore', 'I; me'),
    (577, '試合
shiai', 'match; game; bout; contest'),
    (578, 'もし
moshi', 'if; in case; supposing'),
    (579, '七
nana', 'seven; hepta-'),
    (580, 'ま
ma', 'well; now; come on (interjection)'),
    (581, '会議
kaigi', 'meeting; conference; session; assembly'),
    (582, 'いつ
itsu', 'when; at what time; how soon; normal times'),
    (583, '指摘
shiteki', 'pointing out; identification'),
    (584, '言える
ieru', 'to be possible to say; to be able to say; said; have said'),
    (585, '歩く
aruku', 'to walk'),
    (586, '製品
seihin', 'manufactured goods; finished goods; product'),
    (587, '変化
henka', 'change; variation; alteration; mutation'),
    (588, '結局
kekkyoku', 'after all; in the end; ultimately; eventually'),
    (589, '消費
shouhi', 'consumption; expenditure'),
    (590, '保険
hoken', 'insurance; guarantee'),
    (591, '具体
gutai', 'concrete; tangible; material'),
    (592, 'あげる
ageru', 'to raise; to elevate; to do up (one''s hair); to fly (a kite, etc.)'),
    (593, '人生
jinsei', '(human) life (i.e. conception to death)'),
    (594, '量
ryou', 'quantity; amount; volume; capacity'),
    (595, '米国
beikoku', '(United States of) America; USA; US'),
    (596, '表示
hyouji', 'indication; expression; showing; manifestation'),
    (597, '変える
kaeru', 'to change; to alter; to transform; to convert'),
    (598, '精神
seishin', 'mind; spirit; soul; heart'),
    (599, '街
machi', 'town; block; neighbourhood; neighborhood'),
    (600, '過去
kako', 'the past; bygone days; one''s past (that one would prefer remained secret); past (tense)'),
    (601, 'レベル
reberu', 'level; standard; amount; degree'),
    (602, '我々
wareware', 'we'),
    (603, 'インターネット
intaanetto', 'Internet'),
    (604, '能力
nouryoku', 'ability; faculty'),
    (605, '選ぶ
erabu', 'to choose; to select'),
    (606, '指導
shidou', 'guidance; leadership; instruction; direction'),
    (607, '更新
koushin', 'renewal; update; innovation; improvement'),
    (608, '公開
koukai', 'opening to the public; making available to the public; putting on display; exhibiting'),
    (609, '働く
hataraku', 'to work; to labor; to labour; to function'),
    (610, '屋
ya', '(something) shop; somebody who sells (something) or works as (something); somebody with a (certain) personality trait'),
    (611, 'ほか
hoka', 'other (place, thing, person); the rest; outside; beyond'),
    (612, '女
onna', 'female; woman; female sex; female lover'),
    (613, '昔
mukashi', 'olden days; former'),
    (614, '担当
tantou', 'being in charge (of an area of responsibility); being responsible (for a work role, etc.)'),
    (615, '費
hi', 'cost; expense'),
    (616, 'わたし
watashi', 'I; me'),
    (617, '送る
okuru', 'to send (a thing); to dispatch; to despatch; to transmit'),
    (618, '明日
asu', 'tomorrow; near future'),
    (619, '旅行
ryokou', 'travel; trip; journey; excursion'),
    (620, '夢
yume', 'dream'),
    (621, '明らか
akiraka', 'clear; obvious; evident; plain'),
    (622, '乗る
noru', 'to get on (train, plane, bus, ship, etc.); to get in; to board; to take'),
    (623, 'つくる
tsukuru', 'to make; to produce; to manufacture; to build'),
    (624, '木
ki', 'tree; shrub; bush; wood'),
    (625, '機
ki', 'chance; opportunity; machine; aircraft'),
    (626, '大切
taisetsu', 'important; necessary; indispensable; beloved'),
    (627, '忘れる
wasureru', 'to forget; to leave carelessly; to be forgetful of; to forget about'),
    (628, '局
kyoku', 'bureau; department; office (e.g. post, telephone); broadcasting station (e.g. television, radio)'),
    (629, '行政
gyousei', 'administration; governance; the authorities; authority'),
    (630, '安全
anzen', 'safety; security'),
    (631, '外国
gaikoku', 'foreign country'),
    (632, '増える
fueru', 'to increase; to multiply'),
    (633, '資料
shiryou', 'materials; data; document'),
    (634, '部屋
heya', 'room; chamber; apartment; flat'),
    (635, '行為
koui', 'act; deed; conduct'),
    (636, 'あ
a', 'ah; oh; hey (interjection)'),
    (637, '平成
heisei', 'Heisei era (1989.1.8-2019.4.30)'),
    (638, 'いや
iya', 'no; nay; well; er'),
    (639, 'なん
nan', 'what; how many; many; a lot of'),
    (640, '楽しむ
tanoshimu', 'to enjoy (oneself)'),
    (641, '色
iro', 'colour; color; hue; tint'),
    (642, '待つ
matsu', 'to wait; to await; to look forward to; to anticipate'),
    (643, '登録
touroku', 'registration; accession; register; entry'),
    (644, 'ドイツ
doitsu', 'Germany'),
    (645, 'うまい
umai', 'skillful; skilful; clever; expert'),
    (646, '設定
settei', 'establishment; creation; posing (a problem); setting (movie, novel, etc.)'),
    (647, '述べる
noberu', 'to state; to express; to mention'),
    (648, '成功
seikou', 'success; hit'),
    (649, '努力
doryoku', 'effort; exertion; endeavour; endeavor'),
    (650, '戦
ikusa', 'war; battle; campaign; fight'),
    (651, '団体
dantai', 'organization; organisation; association'),
    (652, '支援
shien', 'support; backing; aid; assistance'),
    (653, '最も
mottomo', 'most; extremely'),
    (654, '自己
jiko', 'self; oneself'),
    (655, '全
zen', 'all; whole; entire; complete'),
    (656, '年度
nendo', 'fiscal year (usu. April 1 to March 31 in Japan); financial year; academic year; school year'),
    (657, '運動
undou', 'exercise; physical training; work-out; appeal'),
    (658, '構造
kouzou', 'structure; construction; makeup; framework'),
    (659, '特別
tokubetsu', 'special; particular; extraordinary; exceptional'),
    (660, '解決
kaiketsu', 'settlement; solution; resolution'),
    (661, '完全
kanzen', 'perfect; complete'),
    (662, '品
shina', 'article; item; thing; goods'),
    (663, '訳
wake', 'reason; cause; meaning; circumstances'),
    (664, '向かう
mukau', 'to face; to go towards; to head towards'),
    (665, '男性
dansei', 'man; male; masculine gender'),
    (666, '結構
kekkou', 'splendid; nice; wonderful; delicious'),
    (667, '産業
sangyou', 'industry; livelihood; occupation'),
    (668, '軍
gun', 'army; armed forces; troops; military authorities'),
    (669, '主
nushi', 'head (of a household, etc.); leader; master; owner'),
    (670, '人気
ninki', 'popularity; public favor; condition (e.g. market); tone'),
    (671, '駅
eki', 'railway station; train station; staging post on a highway (in pre-modern Japan); counter for railway stations and bus stations'),
    (672, '描く
egaku', 'to draw; to paint; to sketch; to depict'),
    (673, '近く
chikaku', 'near; neighbourhood; neighborhood; vicinity'),
    (674, '最終
saishuu', 'last; final; closing'),
    (675, 'ドル
doru', 'dollar; money; cash'),
    (676, '過ぎる
sugiru', 'to pass through; to pass by; to go beyond; to pass (of time)'),
    (677, '保護
hogo', 'protection; safeguard; guardianship; custody'),
    (678, '上げる
ageru', 'to raise; to elevate; to do up (one''s hair); to fly (a kite, etc.)'),
    (679, '再
sai', 're-; again; repeated; deutero-'),
    (680, 'グループ
guruupu', 'group (usu. of people)'),
    (681, '生
nama', 'raw; uncooked; fresh; natural'),
    (682, 'ポイント
pointo', 'point; points (of a railway); switch'),
    (683, 'センター
sentaa', 'centre; center'),
    (684, '開催
kaisai', 'holding (a conference, exhibition, etc.); opening; hosting (e.g. the Olympics)'),
    (685, '方向
houkou', 'direction; orientation; bearing; way'),
    (686, '改革
kaikaku', 'reform; reformation; reorganization'),
    (687, '検索
kensaku', 'looking up (e.g. a word in a dictionary); retrieval (e.g. data); searching for; referring to'),
    (688, '走る
hashiru', 'to run; to run (of a vehicle); to drive; to travel'),
    (689, '生まれる
umareru', 'to be born'),
    (690, '起こる
okoru', 'to occur; to happen'),
    (691, '健康
kenkou', 'health; healthy; sound; fit'),
    (692, '障害
shougai', 'obstacle; impediment; hindrance; difficulty'),
    (693, 'ヶ月
kagetsu', 'months (period of)'),
    (694, '起きる
okiru', 'to get up; to rise; to blaze up (fire); to wake up'),
    (695, '協力
kyouryoku', 'cooperation; collaboration'),
    (696, '時期
jiki', 'time; season; period; phase'),
    (697, '料理
ryouri', 'cooking; cookery; cuisine; meal'),
    (698, '医療
iryou', 'medical care; medical treatment'),
    (699, '頂く
itadaku', 'to receive; to get; to accept; to take'),
    (700, '金融
kinyuu', 'finance; financing; credit transacting; loaning of money'),
    (701, '売る
uru', 'to sell'),
    (702, '試験
shiken', 'examination; exam; test; trial'),
    (703, '進める
susumeru', 'to advance; to move forward; to put (a clock, watch) forward; to carry forward (plans, work, etc.)'),
    (704, '死ぬ
shinu', 'to die; to pass away; to lose spirit; to lose vigor'),
    (705, 'フランス
furansu', 'France'),
    (706, '近い
chikai', 'near; close; short (distance); close (in time)'),
    (707, '立場
tachiba', 'position; situation; viewpoint; standpoint'),
    (708, '契約
keiyaku', 'contract; compact; agreement'),
    (709, 'すでに
sudeni', 'already; too late'),
    (710, '条件
jouken', 'condition; term; requirement; qualification'),
    (711, '放送
housou', 'broadcast; broadcasting'),
    (712, '全国
zenkoku', 'the whole country'),
    (713, '違い
chigai', 'difference; distinction; discrepancy; mistake'),
    (714, '室
shitsu', 'room; chamber; department'),
    (715, 'なあ
naa', 'hey; say; look'),
    (716, '枚
mai', 'counter for flat objects (e.g. sheets of paper); counter for positions or roles; counter for food portions (now only gyōza and soba)'),
    (717, 'ずっと
zutto', 'continuously in some state (for a long time, distance); throughout; all along; the whole time'),
    (718, '作成
sakusei', 'drawing up (e.g. legal document, contract, will, etc.); preparing; writing; framing'),
    (719, '足
ashi', 'foot; paw; arm (of an octopus, squid, etc.); leg'),
    (720, '学ぶ
manabu', 'to study (in depth); to learn; to take lessons in'),
    (721, '成長
seichou', 'growth; development; growing up; becoming an adult'),
    (722, '施設
shisetsu', 'institution; establishment; facility; home (for elderly, orphans, etc.)'),
    (723, '登場
toujou', 'entry (on stage); appearance (on screen); entrance; introduction (into a market)'),
    (724, '知識
chishiki', 'knowledge; information'),
    (725, '携帯
keetai', 'carrying (on one''s person or in the hand); mobile phone; cell phone'),
    (726, '実現
jitsugen', 'implementation (e.g. of a system); materialization; materialisation; realization'),
    (727, '友人
yuujin', 'friend'),
    (728, '海外
kaigai', 'foreign; abroad; overseas'),
    (729, '原因
gen''in', 'cause; origin; source'),
    (730, '実施
jisshi', 'enforcement; implementation; putting into practice; carrying out'),
    (731, '昨年
sakunen', 'last year'),
    (732, '探す
sagasu', 'to search for; to look for; to hunt for; to seek'),
    (733, '病院
byouin', 'hospital; clinic; doctor''s office; doctor''s surgery'),
    (734, '代
dai', 'charge; cost; price; generation'),
    (735, '認識
ninshiki', 'recognition; awareness; perception; understanding'),
    (736, '夏
natsu', 'summer'),
    (737, 'および
oyobi', 'and; as well as'),
    (738, 'イメージ
imeeji', 'image (in one''s mind); impression; mental image; (mental) picture'),
    (739, '段階
dankai', 'grade; level; stage; class'),
    (740, '発生
hassei', 'outbreak; spring forth; occurrence; incidence'),
    (741, '反対
hantai', 'opposition; resistance; antagonism; hostility'),
    (742, '会う
au', 'to meet; to encounter; to see; to have an accident'),
    (743, '期間
kikan', 'period; term; interval'),
    (744, '区
ku', 'ward; borough; city (in Tokyo); district (e.g. electoral)'),
    (745, 'トップ
toppu', 'top; top position; senior management; senior bureaucrat'),
    (746, '条
jou', 'article (in document); provision; stripe; streak'),
    (747, '若い
wakai', 'young; youthful; immature; green'),
    (748, '見せる
miseru', 'to show; to display'),
    (749, '午後
gogo', 'afternoon; p.m.'),
    (750, '税
zei', 'tax'),
    (751, '主張
shuchou', 'claim; insistence; assertion; advocacy'),
    (752, '変更
henkou', 'change; modification; alteration; revision'),
    (753, 'サッカー
sakkaa', 'soccer; seersucker'),
    (754, 'パソコン
pasokon', 'personal computer'),
    (755, '限り
kagiri', 'limit; limits; bounds; degree'),
    (756, '高
kou', 'high; high school'),
    (757, '番組
bangumi', 'program (e.g. TV); programme'),
    (758, '今度
kondo', 'this time; now; next time; another time'),
    (759, '準備
junbi', 'preparation; arrangements; getting ready; provision'),
    (760, '処理
shori', 'processing; dealing with; treatment; disposition'),
    (761, '口
kuchi', 'mouth; opening; hole; gap'),
    (762, '式
shiki', 'equation; formula; expression; ceremony'),
    (763, '絶対
zettai', 'definitely; absolutely; unconditionally; absolute'),
    (764, '伝える
tsutaeru', 'to convey; to report; to transmit; to communicate'),
    (765, '結婚
kekkon', 'marriage'),
    (766, '社長
shachou', 'company president; manager; director'),
    (767, '守る
mamoru', 'to protect; to guard; to defend; to keep (i.e. a promise)'),
    (768, '体験
taiken', '(practical) experience; personal experience; hands-on experience; first-hand experience'),
    (769, '基準
kijun', 'standard; basis; criterion; norm'),
    (770, '発言
hatsugen', 'statement; remark; observation; utterance'),
    (771, '深い
fukai', 'deep; profound; dense; thick'),
    (772, '住む
sumu', 'to live (of humans); to reside; to inhabit; to dwell'),
    (773, '都市
toshi', 'town; city; municipal; urban'),
    (774, 'ぞ
zo', 'adds force or indicates command'),
    (775, '親
oya', 'parent; parents; mother and father; dealer (in cards, mahjong, etc.)'),
    (776, '機会
kikai', 'chance; opportunity'),
    (777, '展開
tenkai', 'development; evolution; progression; unfolding'),
    (778, 'ほしい
hoshii', 'wanted; wished for; in need of; desired'),
    (779, '授業
jugyou', 'lesson; class work; teaching; instruction'),
    (780, 'デザイン
dezain', 'design'),
    (781, '火
hi', 'fire; flame; blaze'),
    (782, '自体
jitai', 'itself; one''s own body; oneself; originally'),
    (783, '興味
kyoumi', 'interest (in something); curiosity (about something); zest (for)'),
    (784, '掲載
keisai', 'publication (e.g. of an article in a newspaper); carrying (e.g. a story); running (e.g. a serial); insertion (e.g. of an advertisement)'),
    (785, '含める
fukumeru', 'to include (in a group or scope); to instruct; to make one understand; to include (a nuance)'),
    (786, '編集
henshuu', 'editing; compilation'),
    (787, '選択
sentaku', 'selection; choice; option'),
    (788, 'いわゆる
iwayuru', 'what is called; as it is called; the so-called; so to speak'),
    (789, '信じる
shinjiru', 'to believe; to believe in; to place trust in; to confide in'),
    (790, 'もん
mon', 'thing; object; article; stuff'),
    (791, '週間
shuukan', 'week'),
    (792, '負担
futan', 'burden; load; responsibility; bearing (a cost, responsibility, etc.)'),
    (793, '文字
moji', 'letter (of alphabet); character; writing'),
    (794, '最大
saidai', 'biggest; greatest; largest; maximum'),
    (795, '無料
muryou', 'free (of charge); gratuitous'),
    (796, '相談
soudan', 'consultation; discussion; discussing; asking (somebody) for advice'),
    (797, '注意
chuui', 'caution; being careful; attention (heed); warning'),
    (798, 'ホテル
hoteru', 'hotel'),
    (799, 'まったく
mattaku', 'really; truly; entirely; completely'),
    (800, '株
kabu', 'stock; share; stump; (clump of) roots'),
    (801, '思える
omoeru', 'to seem; to appear likely'),
    (802, '全部
zenbu', 'all; entire; whole; altogether'),
    (803, 'しっかり
shikkari', 'tightly (holding on); firmly; securely; strongly (built)'),
    (804, '開始
kaishi', 'start; commencement; beginning; initiation'),
    (805, '上がる
agaru', 'to rise; to go up; to come up; to ascend'),
    (806, '身
mi', 'body; oneself; one''s place; one''s position'),
    (807, 'イベント
ibento', 'event'),
    (808, '分析
bunseki', 'analysis'),
    (809, 'アクセス
akusesu', 'access'),
    (810, '詳細
shousai', 'details; particulars; specifics; detailed'),
    (811, '合う
au', 'to come together; to merge; to unite; to meet'),
    (812, '動く
ugoku', 'to move; to stir; to shift; to shake'),
    (813, 'える
eru', 'to get; to earn; to acquire; to procure'),
    (814, '先ほど
sakihodo', 'a short while ago; a moment ago; just now; some time ago'),
    (815, '派
ha', 'clique; group; coterie; (political) faction'),
    (816, 'アップ
appu', 'increasing; uploading; posting (e.g. content); putting online'),
    (817, '将来
shourai', 'future (usually near); prospects'),
    (818, '予算
yosan', 'estimate; budget'),
    (819, '愛
ai', 'love; affection; care; attachment'),
    (820, '目標
mokuhyou', 'goal; target; aim; objective'),
    (821, '台
dai', 'stand; rack; table; bench'),
    (822, '通信
tsuushin', 'correspondence; communication; transmission; news'),
    (823, '比べる
kuraberu', 'to compare; to make a comparison; to compete; to vie'),
    (824, 'プログラム
puroguramu', 'program (of events, music, etc.); programme; program (booklet); brochure'),
    (825, '分野
bunya', 'field; sphere; realm; division'),
    (826, '花
hana', 'flower; blossom; bloom; petal'),
    (827, '向ける
mukeru', 'to turn towards; to point'),
    (828, '国内
kokunai', 'internal; domestic'),
    (829, '土
tsuchi', 'earth; soil; dirt; clay'),
    (830, '時刻
jikoku', 'time; (the) hour; favourable time; opportunity'),
    (831, '逆
gyaku', 'reverse; opposite; converse (of a hypothesis, etc.); inverse (function)'),
    (832, '発見
hakken', 'discovery; detection; finding'),
    (833, 'とにかく
tonikaku', 'anyhow; at any rate; anyway; somehow or other'),
    (834, 'きる
kiru', 'to cut; to cut through; to perform (surgery); to sever (connections, ties)'),
    (835, '最高
saikou', 'most; highest; maximum; uppermost'),
    (836, '頑張る
ganbaru', 'to persevere; to persist; to keep at it; to hang on'),
    (837, '為
tame', 'good; advantage; benefit; welfare'),
    (838, '覚える
oboeru', 'to memorize; to memorise; to commit to memory; to learn by heart'),
    (839, '利益
rieki', 'profit; gains; benefit; advantage'),
    (840, 'どちら
dochira', 'which way; which direction; where; which one (esp. of two alternatives)'),
    (841, '小
shou', 'smallness; small item; short month (i.e. having fewer than 31 days); elementary school'),
    (842, '銀行
ginkou', 'bank; banking institution'),
    (843, '終了
shuuryou', 'end; close; termination'),
    (844, '事務
jimu', 'office work; clerical work; administration; business'),
    (845, '出版
shuppan', 'publication'),
    (846, '連絡
renraku', 'contacting; (making) contact; getting in touch; communication'),
    (847, '正しい
tadashii', 'right; correct; proper; righteous'),
    (848, 'プロ
puro', 'professional'),
    (849, '大会
taikai', 'mass meeting; convention; rally; conference'),
    (850, '練習
renshuu', 'practice; training; drill; (an) exercise'),
    (851, '様々
samazama', 'various; varied; diverse; all sorts of'),
    (852, '娘
musume', 'daughter; girl (i.e. a young, unmarried woman)'),
    (853, '州
shuu', 'state (US, Australia, India, Germany, etc.); province (e.g. Canada); canton (e.g. Switzerland); oblast (e.g. Russia)'),
    (854, 'ファン
fan', 'fan; enthusiast; lover (of); fan (e.g. electric)'),
    (855, '同様
douyou', 'same; similar; (just) like; equal'),
    (856, '小さな
chiisana', 'small; little; tiny'),
    (857, '大阪
oosaka', 'Osaka (city, prefecture); large hill'),
    (858, '共通
kyoutsuu', 'common; shared; mutual; to be common (to)'),
    (859, 'つもり
tsumori', 'intention; plan; conviction; belief'),
    (860, '現代
gendai', 'nowadays; modern era; modern times; present-day'),
    (861, '被害
higai', '(suffering) damage; injury; harm'),
    (862, '住宅
juutaku', 'residence; housing; residential building'),
    (863, '選挙
senkyo', 'election'),
    (864, '新た
arata', 'new; fresh; novel'),
    (865, '大事
daiji', 'important; serious; crucial; valuable'),
    (866, 'あたり
atari', '(in the) neighbourhood; neighborhood; vicinity; nearby'),
    (867, '安い
yasui', 'cheap; inexpensive; calm; peaceful'),
    (868, '山
yama', 'mountain; hill; mine (e.g. coal mine); heap'),
    (869, '批判
hihan', 'criticism; judgement; judgment; comment'),
    (870, '報道
houdou', 'report (of news); reporting; news; information'),
    (871, '動き
ugoki', 'movement; move; motion; trend'),
    (872, '心配
shinpai', 'worry; concern; anxiety; uneasiness'),
    (873, '見つける
mitsukeru', 'to discover; to find (e.g. an error in a book); to come across; to detect'),
    (874, '本日
honjitsu', 'today; this day'),
    (875, '残念
zannen', 'deplorable; regrettable; disappointing; vexing'),
    (876, 'なお
nao', 'still; yet; more; still more'),
    (877, 'クリック
kurikku', 'click'),
    (878, '小さい
chiisai', 'small; little; tiny; slight'),
    (879, '業界
gyoukai', 'business world; business circles; (the) industry'),
    (880, '相当
soutou', 'corresponding to (in meaning, function, etc.); being equivalent to; appropriate; suitable'),
    (881, 'どれ
dore', 'which (of three or more); well; now; c''mon'),
    (882, '議員
giin', 'member of an assembly; member of the Diet; member of parliament; member of Congress'),
    (883, '業務
gyoumu', 'business; affairs; duties; work'),
    (884, 'なか
naka', 'inside; interior; in; among'),
    (885, '章
shou', 'chapter; section; medal; badge'),
    (886, '調べる
shiraberu', 'to examine; to look up; to investigate; to check up'),
    (887, '攻撃
kougeki', 'attack; assault; raid; onslaught'),
    (888, '思い
omoi', 'thought; imagination; mind; heart'),
    (889, 'スポーツ
supootsu', 'sport; sports'),
    (890, 'メンバー
menbaa', 'member; participant; attendee; lineup (sport)'),
    (891, '世紀
seiki', 'century; era; of the century (e.g. fight of the century)'),
    (892, '演奏
ensou', 'musical performance'),
    (893, '家庭
katei', 'home; family; household'),
    (894, '直接
chokusetsu', 'direct; immediate; personal; firsthand'),
    (895, '聴く
kiku', 'to hear; to listen (e.g. to music); to ask; to enquire'),
    (896, '構成
kousei', 'composition; construction; formation; makeup'),
    (897, '文章
bunshou', 'writing; composition; essay; article'),
    (898, '案
an', 'idea; plan; proposal; suggestion'),
    (899, '異なる
kotonaru', 'to differ; to vary; to disagree'),
    (900, '驚く
odoroku', 'to be surprised; to be astonished'),
    (901, '希望
kibou', 'hope; wish; aspiration'),
    (902, 'もと
moto', 'origin; source; base; basis'),
    (903, '記憶
kioku', 'memory; recollection; remembrance; storage'),
    (904, '方々
katagata', 'people; (all) persons; everyone; ladies and gentlemen'),
    (905, '取引
torihiki', 'transactions; dealings; business'),
    (906, '美しい
utsukushii', 'beautiful; pretty; lovely; sweet'),
    (907, '加える
kuwaeru', 'to add; to add up; to sum up; to append'),
    (908, '市民
shimin', 'citizen; citizenry; public; city inhabitant'),
    (909, '超
choo', 'super-; ultra-; hyper-; extreme'),
    (910, 'とおり
toori', 'avenue; street; way; road'),
    (911, '資金
shikin', 'funds; capital'),
    (912, 'メディア
media', 'media'),
    (913, '友達
tomodachi', 'friend; companion'),
    (914, '危険
kiken', 'danger; peril; hazard; risk'),
    (915, '運営
un''ei', 'management; administration; operation'),
    (916, '導入
dounyuu', 'introduction; bringing in; leading in; installation'),
    (917, '予想
yosou', 'expectation; anticipation; prediction; forecast'),
    (918, 'ファイル
fairu', 'file'),
    (919, 'いずれ
izure', 'where; which; who; anyway'),
    (920, 'モデル
moderu', 'model; dummy; mock-up; model (profession)'),
    (921, '必ず
kanarazu', 'always; without exception; necessarily; certainly'),
    (922, 'たとえば
tatoeba', 'for example; for instance; e.g.'),
    (923, '答える
kotaeru', 'to answer; to reply'),
    (924, '発売
hatsubai', 'sale; offering for sale; release (for sale); launch (product)'),
    (925, 'はっきり
hakkiri', 'clearly; plainly; distinctly; to be clear'),
    (926, '寝る
neru', 'to sleep (lying down); to go to bed; to lie in bed; to lie down'),
    (927, '目指す
mezasu', 'to aim at (for, to do, to become); to try for; to have an eye on; to go toward'),
    (928, '話題
wadai', 'topic; subject'),
    (929, '建築
kenchiku', 'construction; architecture (of buildings)'),
    (930, '印象
inshou', 'impression'),
    (931, '詳しい
kuwashii', 'detailed; full; minute; knowing very well'),
    (932, '課題
kadai', 'subject; theme; issue; matter'),
    (933, '事故
jiko', 'accident; incident; trouble; circumstances'),
    (934, 'ライブ
raibu', 'live (esp. concert, show, etc.); live performance; alive'),
    (935, '低い
hikui', 'low (rank, degree, value, content, quality, etc.); low (position); close to the ground; short (height)'),
    (936, 'ソフト
sofuto', 'soft; software; soft hat; felt hat'),
    (937, '額
gaku', '(picture) frame; framed picture; amount (esp. of money); sum'),
    (938, 'る
ru', 'verb ending; colloquial shortening of する'),
    (939, 'バス
basu', 'bus'),
    (940, '困る
komaru', 'to be troubled; to have difficulty; to be in a fix; to be at a loss'),
    (941, '母
haha', 'mother'),
    (942, 'チェック
chekku', 'check; plaid; checkered; checking'),
    (943, 'ちゃんと
chanto', 'diligently; seriously; earnestly; reliably'),
    (944, 'われわれ
wareware', 'we'),
    (945, '学習
gakushuu', 'study; learning; tutorial'),
    (946, '靴
kutsu', 'shoe; shoes; boots; footwear'),
    (947, 'むしろ
mushiro', 'rather; better; instead; if anything'),
    (948, 'まさに
masani', 'exactly; surely; certainly; just'),
    (949, '権利
kenri', 'right; privilege'),
    (950, '発展
hatten', 'development; growth; expansion; extension'),
    (951, '記録
kiroku', 'record; minutes; document; record (e.g. in sports)'),
    (952, '割
wari', 'rate; ratio; proportion; percentage'),
    (953, '光
hikari', 'light; illumination; ray; beam'),
    (954, '個
ko', 'counter for articles; counter for military units; individual'),
    (955, '計算
keisan', 'calculation; reckoning; count; forecast'),
    (956, '雨
ame', 'rain; rainy day; rainy weather; the November suit (in hanafuda)'),
    (957, '設計
sekkei', 'plan; design; layout'),
    (958, '種類
shurui', 'variety; kind; type; category'),
    (959, '非
hi', 'non-; un-; anti-; fault; wrong'),
    (960, '現場
genba', 'actual spot; scene; scene of the crime; site'),
    (961, '途中
tochuu', 'on the way; en route; halfway; in the middle of'),
    (962, '気分
kibun', 'feeling; mood'),
    (963, '昭和
shouwa', 'Shōwa era (1926.12.25-1989.1.7); reminiscent of the Shōwa era; Shōwa-nostalgic; old-fashioned'),
    (964, '地球
chikyuu', 'Earth; the globe'),
    (965, '嬉しい
ureshii', 'happy; glad; pleased; delighted'),
    (966, '移動
idou', 'movement; transfer; migration; removal'),
    (967, '絵
e', 'picture; drawing; painting; sketch'),
    (968, 'ごと
goto', 'each; every'),
    (969, '限る
kagiru', 'to restrict; to limit; to confine; to be restricted to'),
    (970, '料
ryou', 'fee; charge; rate; material'),
    (971, '発行
hakkou', 'publication; issue (of journal, newspaper, etc.); issue (of banknotes, bonds, passport, etc.); raising an event (software)'),
    (972, '宗教
shuukyou', 'religion; religious affiliation; belief; faith'),
    (973, '企画
kikaku', 'planning; project; plan; design'),
    (974, '改正
kaisei', 'revision; amendment; alteration'),
    (975, '数字
suuji', 'numeral; figure; digit; numeric character'),
    (976, '倍
bai', 'twice; double; times; -fold'),
    (977, '線
sen', 'line; stripe; stria; line (e.g. telephone line)'),
    (978, '不安
fuan', 'anxiety; uneasiness; worry; apprehension'),
    (979, '自ら
mizukara', 'oneself; for oneself; personally; in person'),
    (980, '決まる
kimaru', 'to be decided; to be settled; to be fixed; to be arranged'),
    (981, '広い
hiroi', 'spacious; vast; wide'),
    (982, '広告
koukoku', 'advertisement; advertising; announcement; notice'),
    (983, '土地
tochi', 'plot of land; lot; soil; locality'),
    (984, '有名
yuumei', 'famous; fame'),
    (985, '基づく
motozuku', 'to be grounded on; to be based on; to be due to; to originate from'),
    (986, '言語
gengo', 'language'),
    (987, '共同
kyoudou', 'doing together (as equals); sharing; common (land, etc.); joint (statement, etc.)'),
    (988, '年代
nendai', 'age; era; period; date'),
    (989, 'タイプ
taipu', 'type; kind; sort; style'),
    (990, '観る
miru', 'to see; to look; to watch; to view'),
    (991, 'プロジェクト
purojiekuto', 'project'),
    (992, '要求
youkyuu', 'demand; firm request; requisition; requirement'),
    (993, '差
sa', 'difference; variation'),
    (994, '残す
nokosu', 'to leave (behind); to leave (undone); to not finish; to save'),
    (995, '教授
kyouju', 'professor; teaching; instruction'),
    (996, 'さえ
sae', 'even; (if) only; just; as long as'),
    (997, '戦略
senryaku', 'strategy; tactics'),
    (998, '営業
eigyou', 'business; trade; operations; sales'),
    (999, '制
sei', 'system; organization; organisation; imperial command'),
    (1000, '無理
muri', 'unreasonable; unnatural; unjustifiable; impossible')
)
INSERT INTO knowledge_flash_cards (user_id, subject, front, back)
SELECT 'default', 'japanese', seed.front, seed.back
FROM japanese_seed AS seed
WHERE NOT EXISTS (
  SELECT 1
  FROM knowledge_flash_cards AS existing
  WHERE existing.user_id = 'default'
    AND existing.subject = 'japanese' COLLATE NOCASE
    AND existing.front = seed.front COLLATE NOCASE
)
ORDER BY seed.seed_rank;

WITH thai_seed (seed_rank, front, back) AS (
  VALUES
    (1, 'ที่
thi', 'at; place; that; which'),
    (2, 'การ
kan', 'nominalizing prefix; activity; work'),
    (3, 'เป็น
pen', 'to be; to become; to know how to'),
    (4, 'ใน
nai', 'in; inside; within'),
    (5, 'ของ
khong', 'of; belonging to; thing'),
    (6, 'มี
mi', 'to have; there is; to contain'),
    (7, 'จะ
cha', 'will; shall; going to'),
    (8, 'และ
lae', 'and'),
    (9, 'ไม่
mai', 'not; no'),
    (10, 'ได้
dai', 'to get; can; past-tense marker'),
    (11, 'ให้
hai', 'to give; to allow; for'),
    (12, 'ว่า
wa', 'to say; that; to criticize'),
    (13, 'ไป
pai', 'to go; away; onward'),
    (14, 'มา
ma', 'to come; toward the speaker'),
    (15, 'ก็
ko', 'also; then; so'),
    (16, 'ความ
khwam', 'nominalizing prefix; matter; quality'),
    (17, 'คน
khon', 'person; people; classifier for people'),
    (18, 'กับ
kap', 'with; and; to'),
    (19, 'แล้ว
laeo', 'already; then; finished'),
    (20, 'อยู่
yu', 'to be at; to live; progressive marker'),
    (21, 'หรือ
rue', 'or; or not; right?'),
    (22, 'จาก
chak', 'from; to leave; made of'),
    (23, 'กัน
kan', 'each other; together; to prevent'),
    (24, 'นี้
ni', 'this; these'),
    (25, 'แต่
tae', 'but; only; from'),
    (26, 'อย่าง
yang', 'kind; way; like; -ly'),
    (27, 'ต้อง
tong', 'must; to need; to touch'),
    (28, 'ด้วย
duai', 'with; by; also; please'),
    (29, 'ขึ้น
khuen', 'to rise; up; to increase'),
    (30, 'เขา
khao', 'he; she; they; mountain'),
    (31, 'นั้น
nan', 'that; those'),
    (32, 'ผู้
phu', 'person who; one who'),
    (33, 'ซึ่ง
sueng', 'which; that; who'),
    (34, 'ตาม
tam', 'to follow; according to; along'),
    (35, 'มาก
mak', 'very; much; many'),
    (36, 'โดย
doi', 'by; through; because of'),
    (37, 'ใช้
chai', 'to use; to spend; to employ'),
    (38, 'ทาง
thang', 'way; path; means; toward'),
    (39, 'เรื่อง
rueang', 'matter; story; subject'),
    (40, 'เรา
rao', 'we; us; I'),
    (41, 'ยัง
yang', 'still; yet; also'),
    (42, 'ทำ
tham', 'to do; to make; to perform'),
    (43, 'เพื่อ
phuea', 'for; in order to; so that'),
    (44, 'ผม
phom', 'I (male); hair'),
    (45, 'อีก
ik', 'again; more; another'),
    (46, 'หนึ่ง
nueng', 'one; a; one of'),
    (47, 'เมื่อ
muea', 'when; at the time of'),
    (48, 'ถึง
thueng', 'to reach; to; although'),
    (49, 'เข้า
khao', 'to enter; into; toward'),
    (50, 'เพราะ
phro', 'because; because of'),
    (51, 'ดี
di', 'good; well; fine'),
    (52, 'ออก
ok', 'to exit; out; to issue'),
    (53, 'ฉัน
chan', 'I (often female); to eat'),
    (54, 'เกิด
koet', 'to be born; to happen; to arise'),
    (55, 'คือ
khue', 'to be; namely; that is'),
    (56, 'เห็น
hen', 'to see; to think; to agree'),
    (57, 'จึง
chueng', 'therefore; then; so'),
    (58, 'ทำให้
thamhai', 'to cause; to make'),
    (59, 'กว่า
kwa', 'more than; until; rather than'),
    (60, 'ไทย
thai', 'Thai; Thailand; free'),
    (61, 'ไว้
wai', 'to keep; to place; in advance'),
    (62, 'ตัว
tua', 'body; self; classifier for animals and objects'),
    (63, 'ปี
pi', 'year'),
    (64, 'เธอ
thoe', 'you; she; her'),
    (65, 'คุณ
khun', 'you; Mr.; Ms.; virtue'),
    (66, 'ต่อ
to', 'to; per; toward; to continue'),
    (67, 'ทั้ง
thang', 'all; whole; both'),
    (68, 'มัน
man', 'it; they; oily'),
    (69, 'เลย
loei', 'completely; so; beyond; therefore'),
    (70, 'ถ้า
tha', 'if; in case'),
    (71, 'อะไร
arai', 'what; anything; something'),
    (72, 'เวลา
wela', 'time; when'),
    (73, 'ลง
long', 'down; to descend; to record'),
    (74, 'ต่าง
tang', 'different; each; foreign'),
    (75, 'ส่วน
suan', 'part; portion; as for'),
    (76, 'ประเทศ
prathet', 'country; nation'),
    (77, 'อาจ
at', 'may; might; possibly'),
    (78, 'แบบ
baep', 'type; model; pattern; style'),
    (79, 'ถูก
thuk', 'correct; cheap; to be subjected to'),
    (80, 'ทุก
thuk', 'every; each; all'),
    (81, 'วัน
wan', 'day'),
    (82, 'ก่อน
kon', 'before; first; earlier'),
    (83, 'เช่น
chen', 'such as; like; for example'),
    (84, 'อื่น
uen', 'other; another'),
    (85, 'ดู
du', 'to look; to watch; to seem'),
    (86, 'ครั้ง
khrang', 'time; occasion; instance'),
    (87, 'รู้
ru', 'to know; to understand; to feel'),
    (88, 'เอา
ao', 'to take; to want; to bring'),
    (89, 'สอง
song', 'two'),
    (90, 'นำ
nam', 'to lead; to bring; to take'),
    (91, 'งาน
ngan', 'work; job; event'),
    (92, 'สามารถ
samat', 'can; to be able to'),
    (93, 'นาย
nai', 'Mr.; master; employer'),
    (94, 'นะ
na', 'softening or emphasis particle'),
    (95, 'หน้า
na', 'face; front; page; next'),
    (96, 'บอก
bok', 'to tell; to say; to indicate'),
    (97, 'กลับ
klap', 'to return; back; instead'),
    (98, 'แห่ง
haeng', 'place; of; classifier for places'),
    (99, 'บาง
bang', 'some; certain; thin'),
    (100, 'ได้รับ
dairap', 'to receive; to obtain'),
    (101, 'จน
chon', 'until; so much that; poor'),
    (102, 'ด้าน
dan', 'side; aspect; field'),
    (103, 'คิด
khit', 'to think; to calculate; to invent'),
    (104, 'เด็ก
dek', 'child; young person'),
    (105, 'ชีวิต
chiwit', 'life'),
    (106, 'สิ่ง
sing', 'thing; object'),
    (107, 'พระ
phra', 'monk; Buddha image; sacred'),
    (108, 'เหมือน
muean', 'like; similar; as if'),
    (109, 'รับ
rap', 'to receive; to accept; to support'),
    (110, 'หลาย
lai', 'many; several'),
    (111, 'พูด
phut', 'to speak; to say; to talk'),
    (112, 'บ้าน
ban', 'house; home; village'),
    (113, 'ใหม่
mai', 'new; again; recently'),
    (114, 'เคย
khoei', 'ever; used to; accustomed to'),
    (115, 'นี่
ni', 'this; here; hey'),
    (116, 'กลุ่ม
klum', 'group; cluster'),
    (117, 'ปัญหา
panha', 'problem; question; trouble'),
    (118, 'สังคม
sangkhom', 'society; social; community'),
    (119, 'ใคร
khrai', 'who; anyone; someone'),
    (120, 'หา
ha', 'to find; to look for; toward'),
    (121, 'คำ
kham', 'word; saying; classifier for words'),
    (122, 'อยาก
ayak', 'to want; to feel like'),
    (123, 'ใด
dai', 'which; any; what'),
    (124, 'เสียง
siang', 'sound; voice; vote'),
    (125, 'คง
khong', 'probably; likely; to remain'),
    (126, 'มอง
mong', 'to look; to view; to consider'),
    (127, 'ระหว่าง
rawang', 'between; during; among'),
    (128, 'สำหรับ
samrap', 'for; as for'),
    (129, 'น้ำ
nam', 'water; liquid; river'),
    (130, 'ผล
phon', 'result; effect; fruit'),
    (131, 'ใช่
chai', 'yes; correct; to be'),
    (132, 'แสดง
sadang', 'show; play; act'),
    (133, 'กำลัง
kamlang', 'currently; strength; power'),
    (134, 'สร้าง
sang', 'to build; to create'),
    (135, 'ท่าน
than', 'you (formal); person; lord'),
    (136, 'เงิน
ngoen', 'money; silver'),
    (137, 'โลก
lok', 'world; earth'),
    (138, 'ช่วย
chuai', 'to help; please'),
    (139, 'กำหนด
kamnot', 'to specify; to set; schedule'),
    (140, 'จริง
ching', 'true; real; really'),
    (141, 'ขอ
kho', 'to ask for; to request; may I'),
    (142, 'ทำงาน
thamngan', 'to work'),
    (143, 'ระบบ
rabop', 'system; method'),
    (144, 'ใหญ่
yai', 'big; large; important'),
    (145, 'ลูก
luk', 'child; offspring; classifier for round objects'),
    (146, 'เอง
eng', 'self; oneself; alone'),
    (147, 'อัน
an', 'one; item; classifier for small objects'),
    (148, 'พอ
pho', 'enough; when; as soon as'),
    (149, 'ที่สุด
thisut', 'maximally; most; largest'),
    (150, 'แม่
mae', 'mother; mom; female parent'),
    (151, 'พบ
phop', 'to meet; to find; to encounter'),
    (152, 'บน
bon', 'on; above; upon'),
    (153, 'เสีย
sia', 'to lose; broken; spoiled; intensifying particle'),
    (154, 'แก่
kae', 'old; aged; to; for'),
    (155, 'ควร
khuan', 'ought to; should'),
    (156, 'เมือง
mueang', 'city; town; downtown'),
    (157, 'น้อย
noi', 'a few; little; few'),
    (158, 'เดิน
doen', 'to walk; to travel; to operate'),
    (159, 'สี
si', 'color; paint'),
    (160, 'น่า
na', 'likely to; worthy of; appealing'),
    (161, 'พี่
phi', 'elder sister or brother'),
    (162, 'ร่วม
ruam', 'together; to join; to share'),
    (163, 'พัฒนา
phatthana', 'to develop; to improve'),
    (164, 'ใจ
chai', 'mind; heart; spirit'),
    (165, 'หาก
hak', 'if; in case; should'),
    (166, 'มาตรา
matra', 'article; section; measure; scale'),
    (167, 'สูง
sung', 'high; tall'),
    (168, 'กิน
kin', 'to eat; to consume; to take up'),
    (169, 'ส่ง
song', 'hand; forward; send'),
    (170, 'เดียว
diao', 'one only; only; single'),
    (171, 'แรก
raek', 'first; original; primary'),
    (172, 'กรณี
korani', 'case; instance; situation'),
    (173, 'ระดับ
radap', 'level; class; degree'),
    (174, 'ตัวเอง
tua-eng', 'ourselves; oneself'),
    (175, 'กฎหมาย
kotmai', 'law; statute; legislation'),
    (176, 'กล่าว
klao', 'deliver a speech; make a speech; say'),
    (177, 'อาหาร
ahan', 'food'),
    (178, 'เกี่ยวกับ
kiaokap', 'about; regarding; concern'),
    (179, 'ดังกล่าว
dangklao', 'as above; as stated; as mentioned above'),
    (180, 'นัก
nak', 'person who; specialist; very (prefix/adverb)'),
    (181, 'จัด
chat', 'to arrange; to organize; to classify'),
    (182, 'ช่วง
chuang', 'part; period; section'),
    (183, 'ฝ่าย
fai', 'group; side; party'),
    (184, 'ลักษณะ
laksana', 'characteristic; feature; appearance'),
    (185, 'หลัง
lang', 'after; behind; back'),
    (186, 'จำนวน
chamnuan', 'amount; sum; quantity'),
    (187, 'ข้อ
kho', 'point; section; item'),
    (188, 'พวก
phuak', 'company; set; group'),
    (189, 'ตน
ton', 'self; oneself'),
    (190, 'รวม
ruam', 'include; total; add'),
    (191, 'สาว
sao', 'young woman; girl'),
    (192, 'เพื่อน
phuean', 'friend; mate; buddy'),
    (193, 'บุคคล
bukkhon', 'people; person; individual'),
    (194, 'ถาม
tham', 'ask'),
    (195, 'ครับ
khrap', 'polite male sentence ending; yes'),
    (196, 'บ้าง
bang', 'some; any; somewhat'),
    (197, 'พิจารณา
phicharana', 'consider; investigate; examine'),
    (198, 'อำนาจ
amnat', 'right; might; power'),
    (199, 'วันที่
wanthi', 'date'),
    (200, 'ภาพ
phap', 'picture; image; vision'),
    (201, 'ตา
ta', 'eye; maternal grandfather; grandfather'),
    (202, 'ค่า
kha', 'due; cost; price'),
    (203, 'ผ่าน
phan', 'to pass; through; to undergo'),
    (204, 'ห้อง
hong', 'room; chamber'),
    (205, 'หนังสือ
nangsue', 'book; letter'),
    (206, 'ข้อมูล
khomun', 'information; data'),
    (207, 'ยิ่ง
ying', 'even more; increasingly; the more...'),
    (208, 'ดัง
dang', 'loud; famous; as; such as'),
    (209, 'ทรง
song', 'royal/formal verb prefix; shape; to maintain'),
    (210, 'ตั้งแต่
tangtae', 'from; since'),
    (211, 'พ่อ
pho', 'father; dad; daddy'),
    (212, 'ต่อไป
topai', 'next; later; further'),
    (213, 'สำคัญ
samkhan', 'serious; vital; crucial'),
    (214, 'เปิด
poet', 'to open; to turn on; to reveal'),
    (215, 'เศรษฐกิจ
setthakit', 'economic affairs; economy'),
    (216, 'ไหน
nai', 'where; which'),
    (217, 'กระทำ
kratham', 'carry out; do; make'),
    (218, 'ตั้ง
tang', 'stand on end; set up; place'),
    (219, 'เข้าใจ
khaochai', 'understand; comprehend'),
    (220, 'ชอบ
chop', 'fond of; be pleased; be righteous'),
    (221, 'ภาษา
phasa', 'words; language; speech'),
    (222, 'ตรง
trong', 'straight; exact; at; directly'),
    (223, 'เรียน
rian', 'to study; to learn; polite address'),
    (224, 'ตอน
ton', 'part; section; division'),
    (225, 'รัฐ
rat', 'state; country; land'),
    (226, 'การศึกษา
kansueksa', 'education; study; learning'),
    (227, 'ก็ได้
kotai', 'all right; fine; OK'),
    (228, 'รู้สึก
rusuek', 'feel; touch'),
    (229, 'ขนาด
khanat', 'size; measure; proportion'),
    (230, 'เท่านั้น
thaonan', 'only; simply; merely'),
    (231, 'นั่ง
nang', 'place; sit; squat'),
    (232, 'ชื่อ
chue', 'name; title; heading'),
    (233, 'เดือน
duean', 'month; moon'),
    (234, 'ชาติ
chati', 'life; family; country'),
    (235, 'รัฐบาล
ratthaban', 'government'),
    (236, 'หลัก
lak', 'essential; post; major'),
    (237, 'นาน
nan', 'for a long time; long; extensively'),
    (238, 'รถ
rot', 'car; motor car; vehicle'),
    (239, 'จีน
chin', 'China'),
    (240, 'ฟัง
fang', 'comply with; hear; listen'),
    (241, 'ภายใน
phainai', 'in; within; inside'),
    (242, 'แต่ละ
taela', 'each'),
    (243, 'ละ
la', 'and so on; and so forth; and all the rest'),
    (244, 'ต้องการ
tongkan', 'want; need; ask'),
    (245, 'ตาย
tai', 'kick the bucket; be out of order; be dead'),
    (246, 'มือ
mue', 'hand; holder; stakeholder'),
    (247, 'หญิง
ying', 'girl; woman; female'),
    (248, 'เรียก
riak', 'call; cry; shout'),
    (249, 'รูป
rup', 'body; form; picture'),
    (250, 'บาท
bat', 'feet; foot; stanza'),
    (251, 'ประชาชน
prachachon', 'people; mass; crowd'),
    (252, 'ยา
ya', 'drug; medicine; dose'),
    (253, 'มนุษย์
manut', 'man or woman; human being; human'),
    (254, 'ลด
lot', 'let down; pull down; fall'),
    (255, 'ผลิต
phlit', 'turn out; make; create'),
    (256, 'ซื้อ
sue', 'pay for; buy; purchase'),
    (257, 'หมด
mot', 'come to an end; be finished; terminate'),
    (258, 'การเมือง
kanmueang', 'political affairs; politics'),
    (259, 'ขาย
khai', 'sell; vend'),
    (260, 'ปฏิบัติ
patibat', 'comply with; abide by; carry out'),
    (261, 'พร้อม
phrom', 'be ready; be prepared; be finished'),
    (262, 'มัก
mak', 'often; frequently'),
    (263, 'รักษา
raksa', 'beware of; have a treatment; be careful'),
    (264, 'เลือก
lueak', 'pick; choose; select'),
    (265, 'อ่าน
an', 'read'),
    (266, 'อย่างไร
yangrai', 'what; how'),
    (267, 'เขียน
khian', 'write; trace'),
    (268, 'ล่ะ
la', 'particle used at the end of a question, command or entreaty'),
    (269, 'ระยะ
raya', 'in the time of; in the period of; space'),
    (270, 'ค่ะ
kha', 'yes'),
    (271, 'ตลอด
talot', 'all over; through; throughout'),
    (272, 'สู่
su', 'to; toward; drop in on'),
    (273, 'ความคิด
khwamkhit', 'though; idea; notion'),
    (274, 'หรือไม่
ruemai', 'or not'),
    (275, 'ราคา
rakha', 'cost; price; worth'),
    (276, 'ประชุม
prachum', 'hold a meeting; round up; meet'),
    (277, 'ผู้หญิง
phuying', 'woman; female; lady'),
    (278, 'ติด
tit', 'set fire to; next to; close to'),
    (279, 'ใส่
sai', 'in; put something in; on'),
    (280, 'ศึกษา
sueksa', 'read up; mug up; study'),
    (281, 'เก็บ
kep', 'take in; pick up; keep'),
    (282, 'ชั้น
chan', 'year; story; level'),
    (283, 'เดียวกัน
diaokan', 'same; identical'),
    (284, 'สิทธิ
sitthi', 'right; authority'),
    (285, 'ประโยชน์
prayot', 'use; benefit; advantage'),
    (286, 'คณะกรรมการ
khanakammakan', 'board; council; committee'),
    (287, 'แค่
khae', 'no more and no less; just; only'),
    (288, 'เปลี่ยน
plian', 'change; vary; alter'),
    (289, 'ปัจจุบัน
patchuban', 'at the present moment; at this time; at present'),
    (290, 'เจ้า
chao', 'god; lord; royal'),
    (291, 'พื้นที่
phuenthi', 'place; area; district'),
    (292, 'คะ
kha', 'ending word; particle'),
    (293, 'วิธี
withi', 'way; means; process'),
    (294, 'ตำแหน่ง
tamnaeng', 'place; post; office'),
    (295, 'ทำไม
thammai', 'why'),
    (296, 'ประจำ
pracham', 'be stationed; be placed permanently; be posted'),
    (297, 'พยายาม
phayayam', 'make an effort; try; attempt'),
    (298, 'เนื่องจาก
nueangchak', 'due to the fact that; as; because'),
    (299, 'โอกาส
okat', 'occasion (for); time; chance'),
    (300, 'แม้
mae', 'if; even if; even though'),
    (301, 'สมัย
samai', 'time; age; period'),
    (302, 'อย่า
aya', 'do not; never; don''t'),
    (303, 'สัมพันธ์
samphan', 'association; link; connection'),
    (304, 'ประเภท
praphet', 'kind; class; type'),
    (305, 'เหตุ
het', 'cause; reason; source'),
    (306, 'ตอบ
top', 'answer; respond; reply'),
    (307, 'วัฒนธรรม
watthanatham', 'way of life; culture; civilization'),
    (308, 'ตนเอง
ton-eng', 'self; oneself'),
    (309, 'นั่น
nan', 'that; those'),
    (310, 'สัก
sak', 'teak tree; teak; just'),
    (311, 'สินค้า
sinkha', 'stuff; stock; goods'),
    (312, 'เดิม
doem', 'old; former; primary'),
    (313, 'จำเป็น
champen', 'have to; need to; must'),
    (314, 'เปลี่ยนแปลง
plianplaeng', 'change to; turn into; transform into'),
    (315, 'ถือ
thue', 'believe in; rely on; depend on'),
    (316, 'เล่า
lao', 'tell; describe; relate'),
    (317, 'ประกอบ
prakop', 'be added to; be composed of; consist of'),
    (318, 'ชนิด
chanit', 'kind; type; sort'),
    (319, 'กระทรวง
krasuang', 'ministry'),
    (320, 'ปรากฏ
prakot', 'be visible; be apparent; be evident'),
    (321, 'แล้วก็
laeoko', 'and then; and afterwards; and subsequently'),
    (322, 'ชาย
chai', 'man; male; edge'),
    (323, 'ดำเนินการ
damnoenkan', 'engage in; carry on; carry out'),
    (324, 'รอบ
rop', 'show; turn; round'),
    (325, 'จังหวัด
changwat', 'province'),
    (326, 'ใบ
bai', 'leaf; foliage'),
    (327, 'นอน
non', 'lie down; sleep'),
    (328, 'ทั้งหมด
thangmot', 'all; total; completely'),
    (329, 'เกิน
koen', 'more; over; too much'),
    (330, 'สุข
suk', 'happiness; delight; enjoyment'),
    (331, 'รู้จัก
ruchak', 'be acquainted with; know; come across'),
    (332, 'ครู
khru', 'school teacher; teacher; instructor'),
    (333, 'โดยเฉพาะ
doichapho', 'especially; particularly; specifically'),
    (334, 'ดังนั้น
dangnan', 'in consequence; in this way; like that'),
    (335, 'ร้าน
ran', 'store; shop; booth'),
    (336, 'ทราบ
sap', 'know; see; understand'),
    (337, 'ประมาณ
praman', 'about; around; approximately'),
    (338, 'จุด
chut', 'fact; main idea; opinion'),
    (339, 'ง่าย
ngai', 'with ease; be easy; be simple'),
    (340, 'โครงการ
khrongkan', 'plan; project; task'),
    (341, 'ตัวอย่าง
tuayyang', 'example; model; instance'),
    (342, 'ข้าง
khang', 'part; group; side'),
    (343, 'ภาค
phak', 'part; area; district'),
    (344, 'คืน
khuen', 'night-time; night; evening'),
    (345, 'โรค
rok', 'disease; illness; disorder'),
    (346, 'อาการ
akan', 'body part; organ; indication'),
    (347, 'อายุ
ayu', 'age'),
    (348, 'เหล่านี้
laoni', 'these'),
    (349, 'พา
pha', 'take; bring; lead'),
    (350, 'แก
kae', 'you'),
    (351, 'แตกต่าง
taektang', 'be different; be unlike; be dissimilar'),
    (352, 'น้อง
nong', 'younger person; brother; sister'),
    (353, 'หมอ
mo', 'doctor'),
    (354, 'ความรู้สึก
khwamrusuek', 'feeling; passion; emotion'),
    (355, 'เชื่อ
chuea', 'believe in; have faith in; buy on credit'),
    (356, 'ล้าน
lan', 'million; bald-headed; bald'),
    (357, 'ยาว
yao', 'be long; long; extended'),
    (358, 'ราชการ
ratchakan', 'service of the crown; government service; public service'),
    (359, 'ครอบครัว
khropkhrua', 'family'),
    (360, 'ไหม
haimai', 'question particle; silk'),
    (361, 'เดินทาง
doenthang', 'take a trip; go; travel'),
    (362, 'นา
na', 'field; farm'),
    (363, 'โรงเรียน
rongrian', 'school'),
    (364, 'คณะ
khana', 'branch of study; school; group'),
    (365, 'สภา
sapha', 'house; board; council'),
    (366, 'สภาพ
saphap', 'state; condition; plight'),
    (367, 'ที
thi', 'time; chance; opportunity'),
    (368, 'พรรค
phak', 'group; party'),
    (369, 'วัด
wat', 'house of worship; house of prayer; temple and temple grounds'),
    (370, 'ประกาศ
prakat', 'notice; announcement; declaration'),
    (371, 'นาง
nang', 'woman; lady; Mrs.'),
    (372, 'กลาง
klang', 'half; center; middle'),
    (373, 'แรง
raeng', 'might; power; force'),
    (374, 'คู่
khu', 'two; couple; partner'),
    (375, 'ตลาด
talat', 'market place; market; mart'),
    (376, 'กลายเป็น
klaipen', 'change to; turn into; become'),
    (377, 'จับ
chap', 'hold; catch; grasp'),
    (378, 'วิจัย
wichai', 'research; study; probe'),
    (379, 'แนว
naeo', 'way; line; process'),
    (380, 'ข้าว
khao', 'rice; grain'),
    (381, 'หัน
han', 'face about; turn around; move around'),
    (382, 'ไม่ว่า
maiwa', 'irrespective of; regardless of; no matter what/who/where'),
    (383, 'เฉพาะ
chapho', 'especially; particularly; specifically'),
    (384, 'ยก
yok', 'to lift; to raise; to cite; to exempt'),
    (385, 'อาศัย
asai', 'use; apply; settle'),
    (386, 'ย่อม
yom', 'of course; not heavy; can'),
    (387, 'ชุด
chut', 'team; set; group'),
    (388, 'หนู
nu', 'mouse; rat'),
    (389, 'นโยบาย
nayobai', 'system; plan; policy'),
    (390, 'ความรู้
khwamru', 'information; knowledge; awareness'),
    (391, 'ยอม
yom', 'give in; allow; agree'),
    (392, 'ราย
rai', 'case; person; party'),
    (393, 'ควบคุม
khuapkhum', 'control; command; limit'),
    (394, 'ธรรมชาติ
thammachat', 'natural; nature; creation'),
    (395, 'วาง
wang', 'lay (down); put (down); set down'),
    (396, 'ส่วนใหญ่
suanyai', 'majority; most; almost'),
    (397, 'ปกติ
pokti', 'usually; normally; regularly'),
    (398, 'ยืน
yuen', 'be on one''s feet; long-lasting; long'),
    (399, 'สัญญา
sanya', 'contract; agreement; promise'),
    (400, 'สมาชิก
samachik', 'member; fellow'),
    (401, 'นิยม
niyom', 'popular; to prefer; convention'),
    (402, 'รอ
ro', 'to wait; to await'),
    (403, 'หลังจาก
langchak', 'after'),
    (404, 'ต้น
ton', 'tree; beginning; first; classifier for plants'),
    (405, 'อนุญาต
anuyat', 'give agreement or permission; allow; consent'),
    (406, 'ร่าง
rang', 'body; form; figure'),
    (407, 'สอน
son', 'coach; guide; teach'),
    (408, 'ญี่ปุ่น
yipun', 'Japan'),
    (409, 'ทางการ
thangkan', 'government authorities; government'),
    (410, 'เปล่า
plao', 'no; empty; naked'),
    (411, 'ใกล้
klai', 'by; come near; next'),
    (412, 'สิบ
sip', 'ten'),
    (413, 'แก้ไข
kaekhai', 'improve; correct; fix'),
    (414, 'พิเศษ
phiset', 'special; extraordinary; specially'),
    (415, 'จัดการ
chatkan', 'take charge of; deal; handle'),
    (416, 'ปาก
pak', 'mouth; lip'),
    (417, 'เป็นต้น
penton', 'and so on; and so forth; etc.'),
    (418, 'ความหมาย
khwammai', 'sense; meaning; importance'),
    (419, 'ยิ้ม
yim', 'smile; beam'),
    (420, 'ทั้งนี้
thangni', 'so as to; for the purpose that; in order that'),
    (421, 'ยุค
yuk', 'times; age; period'),
    (422, 'สัตว์
sat', 'animal; beast; creature'),
    (423, 'บท
bot', 'part; episode; chapter'),
    (424, 'รวมทั้ง
ruamthang', 'consist of; include; involve'),
    (425, 'เขต
khet', 'area; region; zone'),
    (426, 'หาย
hai', 'be lost; be missing; be cured'),
    (427, 'นอก
nok', 'outside; external; outdoor'),
    (428, 'ไม้
mai', 'plant; tree; wood'),
    (429, 'บังคับ
bangkhap', 'give an order; force; direct'),
    (430, 'ยาก
yak', 'be hard; be difficult; be complicated'),
    (431, 'อัตรา
attra', 'position; rate; tariff, scale, schedule'),
    (432, 'เชิง
choeng', 'base; foot; manner'),
    (433, 'ตรวจ
truat', 'check; survey; explore'),
    (434, 'วันนี้
wanni', 'today'),
    (435, 'สำนักงาน
samnakngan', 'office; bureau'),
    (436, 'จบ
chop', 'come to an end; end; finish'),
    (437, 'สัมภาษณ์
samphat', 'interview'),
    (438, 'ทันที
thanthi', 'at once; right away, promptly; quickly'),
    (439, 'เจอ
choe', 'come across; find; meet'),
    (440, 'ยอมรับ
yomrap', 'agree; accept; plead guilty'),
    (441, 'เจ้าของ
chaokhong', 'owner; proprietor; proprietress'),
    (442, 'นอกจาก
nokchak', 'aside from; apart from; other than'),
    (443, 'ชุมชน
chumchon', 'community; mass; crowd'),
    (444, 'ทั่ว
thua', 'in all place; over; completely'),
    (445, 'ขาด
khat', 'lack of; be short of; have a shortage of'),
    (446, 'ยังไง
yangngai', 'what; how'),
    (447, 'อา
a', 'uncle'),
    (448, 'ไง
ngai', 'how'),
    (449, 'สวย
suai', 'be beautiful; be splendid; be gorgeous'),
    (450, 'เจ้าหน้าที่
chaonathi', 'office worker; staff member; official'),
    (451, 'รายงาน
rai-ngan', 'written record; give an account of; provide information'),
    (452, 'ข่าว
khao', 'news; information'),
    (453, 'ฉบับ
chabap', 'issue; version; edition'),
    (454, 'ฐานะ
thana', 'position; status; condition'),
    (455, 'มิ
mi', 'not; no'),
    (456, 'สถาบัน
sathaban', 'institute; institution'),
    (457, 'ประธาน
prathan', 'president; subject; leader'),
    (458, 'ปรับ
prap', 'impose a fine; inflict a penalty; even'),
    (459, 'สนับสนุน
sanapsanun', 'give support to; help; support'),
    (460, 'โต
to', 'be big; be large; be huge'),
    (461, 'เกี่ยวข้อง
kiaokhong', 'deal; link; concern'),
    (462, 'แพทย์
phaet', 'medical practitioner; doctor; physician'),
    (463, 'ดังนี้
dangni', 'as follows'),
    (464, 'เสมอ
samoe', 'be equal; be even; be balanced'),
    (465, 'หล่อน
lon', 'she/her'),
    (466, 'ตอนนี้
tonni', 'at this time; at this moment; at present'),
    (467, 'เครื่อง
khrueang', 'machine; tool; appliance; classifier'),
    (468, 'แก้
kae', 'take off; correct; fix'),
    (469, 'ทหาร
thahan', 'military; soldier'),
    (470, 'เหลือ
luea', 'leave; remain; surplus'),
    (471, 'ระเบียบ
rabiap', 'order; rule; regulation'),
    (472, 'วิเคราะห์
wikhro', 'consider; analyze; contemplate'),
    (473, 'แดง
daeng', 'red; come to light; be revealed'),
    (474, 'อารมณ์
arom', '(taking to) mind heart; (taking into) consideration; feeling'),
    (475, 'จิต
chit', 'mind; heart; thoughts'),
    (476, 'ช่วยเหลือ
chuailuea', 'help; aid; assist'),
    (477, 'ยังคง
yangkhong', 'remain'),
    (478, 'ปล่อย
ploi', 'to release; to let go; allow'),
    (479, 'ขาว
khao', 'light in colour; be white; white'),
    (480, 'เหตุผล
hetphon', 'reason'),
    (481, 'ปลา
pla', 'fish'),
    (482, 'ต่างประเทศ
tangprathet', 'foreign country; foreign (/strange) land'),
    (483, 'สั่ง
sang', 'blow the nose; give/issue orders; order'),
    (484, 'มิได้
midai', 'not; no'),
    (485, 'ร้อน
ron', 'hot; tropical; steamy'),
    (486, 'ปกครอง
pokkhrong', 'rule; govern; administer'),
    (487, 'เน้น
nen', 'play up; stress; highlight'),
    (488, 'ประตู
pratu', 'door; goal; gate'),
    (489, 'ถือว่า
thuewa', 'be regarded as; regard as; think'),
    (490, 'รูปแบบ
rupbaep', 'format'),
    (491, 'ความสำคัญ
khwamsamkhan', 'importance; emphasis; significance'),
    (492, 'เรือ
ruea', 'ship; boat; craft'),
    (493, 'หมายถึง
maithueng', 'is; be; are'),
    (494, 'เต็ม
tem', 'be flooded with; be glutted with; be filled with'),
    (495, 'ธุรกิจ
thurakit', 'business; trade; traffic'),
    (496, 'ชัดเจน
chatchen', 'be obvious; be clear; be distinct'),
    (497, 'นับ
nap', 'count as; regard as; adopt as'),
    (498, 'แยก
yaek', 'part; separate; split'),
    (499, 'ร่างกาย
rangkai', 'body'),
    (500, 'อาจารย์
achan', 'master; professor; teacher'),
    (501, 'ทั่วไป
thuapai', 'general; common; universal'),
    (502, 'คุย
khui', 'talk; speak; chat'),
    (503, 'ศาล
san', 'court of justice; joss house; law court'),
    (504, 'ต่ำ
tam', 'low; short; inferior'),
    (505, 'ความผิด
khwamphit', 'wrong; mistake; fault'),
    (506, 'มหาวิทยาลัย
mahawitthayalai', 'university'),
    (507, 'พัก
phak', 'for a while; for a time; take a vacation'),
    (508, 'ดิฉัน
dichan', 'I; me'),
    (509, 'ปิด
pit', 'to close; to shut; to turn off'),
    (510, 'สุดท้าย
sutthai', 'last; final; ultimate'),
    (511, 'ต่อมา
toma', 'after that; later; afterwards'),
    (512, 'จำ
cham', 'remember; recognize; recall'),
    (513, 'มากมาย
makmai', 'a lot of; many; several'),
    (514, 'แรงงาน
raengngan', 'work; hand; labor'),
    (515, 'กลัว
klua', 'be afraid of; be scared; be anxious'),
    (516, 'ดำ
dam', 'remain under water; black; dark'),
    (517, 'เหนือ
nuea', 'north; on top of; on'),
    (518, 'ใต้
tai', 'south; under; below'),
    (519, 'เหตุการณ์
hetkan', 'event; episode; incident'),
    (520, 'ถนน
thanon', 'street; road; avenue'),
    (521, 'วิ่ง
wing', 'run'),
    (522, 'ไอ้
ai', 'you; word used for men, showing contempt'),
    (523, 'กระบวนการ
krabuankan', 'system; process; method'),
    (524, 'ได้ยิน
daiyin', 'hear'),
    (525, 'ตก
tok', 'to fall; to drop; to fail; to be omitted'),
    (526, 'ทอง
thong', 'gold'),
    (527, 'นึก
nuek', 'bring to mind; think; consider'),
    (528, 'แจ้ง
chaeng', 'to inform; to notify; clear'),
    (529, 'เหมาะสม
mosom', 'be proper; be suitable; be appropriate'),
    (530, 'ดาว
dao', 'five-pointed star; star; sika deer'),
    (531, 'ธรรม
tham', 'Teaching of Buddha; doctrine; dharma'),
    (532, 'เส้น
sen', 'unit of length equal to 40 metres; numerative noun of road, long thing; line'),
    (533, 'จ่าย
chai', 'pay; spend; divide'),
    (534, 'ป่า
pa', 'forest; jungle'),
    (535, 'ร้อง
rong', 'make a complaint; ask for; cry out'),
    (536, 'ป้องกัน
pongkan', 'ward off; guard against; protect'),
    (537, 'เหรอ
roe', 'word used to end yes-no question'),
    (538, 'สุด
sut', 'extremely; utterly; exceedingly'),
    (539, 'กรรมการ
kammakan', 'board; committee member; committee'),
    (540, 'ปัจจัย
patchai', 'factor; cause; essential resource'),
    (541, 'ทำการ
thamkan', 'do; work; perform'),
    (542, 'เย็น
yen', 'cool; cold; evening'),
    (543, 'ตัดสินใจ
tatsinchai', 'believe on firmly; have decided; make up one''s mind'),
    (544, 'อุตสาหกรรม
utsahakam', 'industry'),
    (545, 'คดี
khadi', 'case; lawsuit'),
    (546, 'สายตา
saita', 'sight; eyesight'),
    (547, 'เร็ว
reo', 'fast; quick; early'),
    (548, 'คำถาม
khamtham', 'problem; question; subject'),
    (549, 'ชน
chon', 'people; get close to; collide with'),
    (550, 'ค้า
kha', 'buy and sell; traffic in; do business'),
    (551, 'หัวเราะ
huaro', 'be in stitches; laugh; chuckle'),
    (552, 'นอกจากนี้
nokchakni', 'in addition to; other than; except'),
    (553, 'ทะเล
thale', 'sea; marine'),
    (554, 'พระราชบัญญัติ
phraratchabanyat', 'act'),
    (555, 'ศรี
si', 'honour; glory; fame'),
    (556, 'ที่ดิน
thidin', 'lot; land; earth'),
    (557, 'รุ่น
run', 'time; age; period'),
    (558, 'ตำรวจ
tamruat', 'police; police constable; cop'),
    (559, 'ซี
si', 'C language; C'),
    (560, 'จนถึง
chonthueng', 'to; up to; until'),
    (561, 'ที่ผ่านมา
thiphanma', 'last; preceding'),
    (562, 'พฤติกรรม
phruetikam', 'action; conduct; behaviour'),
    (563, 'กรม
krom', 'department; bureau; regiment'),
    (564, 'ทิ้ง
thing', 'to throw away; to leave; to abandon'),
    (565, 'โครงสร้าง
khrongsang', 'construction; organization; structure'),
    (566, 'แหล่ง
laeng', 'place; area; position'),
    (567, 'ขณะที่
khanathi', 'as; when; while'),
    (568, 'เสร็จ
set', 'be cornered; be at bay; be checkmated'),
    (569, 'เก่า
kao', 'old; ancient; outdated'),
    (570, 'เพิ่ง
phoeng', 'just; just now'),
    (571, 'ที่มา
thima', 'cause; source; origin'),
    (572, 'ตรวจสอบ
truatsop', 'check; investigate; examine'),
    (573, 'ร้อย
roi', 'string together; hundred; lieutenant'),
    (574, 'ราช
rat', 'king; royal; sovereign'),
    (575, 'ระบุ
rabu', 'give the name; name; mention'),
    (576, 'ค่อย
khoi', 'gradually; gently; softly'),
    (577, 'แก้ว
kaeo', 'glass; cup; crystal'),
    (578, 'เลิก
loek', 'give up; break up; stop'),
    (579, 'รายการ
raikan', 'list of items; list; record'),
    (580, 'ผู้นำ
phunam', 'head; chief; leader'),
    (581, 'คุณภาพ
khunphap', 'worth; value; quality'),
    (582, 'ความจริง
khwamching', 'fact; truth; actuality'),
    (583, 'ศาสนา
satsana', 'religious; religion'),
    (584, 'กิจกรรม
kitchakam', 'operation; activity'),
    (585, 'อดีต
adit', 'the past; previous times; former'),
    (586, 'เช่นนี้
chenni', 'in this way; like this; such'),
    (587, 'หนุ่ม
num', 'boy; youth; lad'),
    (588, 'ส่งเสริม
songsoem', 'to promote; to support; to encourage'),
    (589, 'กิจการ
kitchakan', 'work; business; trade'),
    (590, 'แน่นอน
naenon', 'certainly; definitely; surely'),
    (591, 'ขั้น
khan', 'level; step; stage'),
    (592, 'ข้าพเจ้า
khapchao', 'I'),
    (593, 'ตัด
tat', 'to cut; to sever; to decide'),
    (594, 'หน่วยงาน
nuai-ngan', 'agency; organization; work unit'),
    (595, 'ผ้า
pha', 'clothes; clothing; fabric'),
    (596, 'เกือบ
kueap', 'almost; nearly; closely'),
    (597, 'ก็ตาม
kotam', 'no matter; whatever'),
    (598, 'สถานที่
sathanthi', 'place; point; site'),
    (599, 'ชาวบ้าน
chaoban', 'ordinary people; people; folk'),
    (600, 'หนัง
nang', 'film; movie; skin'),
    (601, 'หน่อย
noi', 'a little while; for a while; a little'),
    (602, 'เพศ
phet', 'sex; gender'),
    (603, 'พระองค์
phra-ong', 'His Majesty; His Highness; Her Majesty'),
    (604, 'ความสามารถ
khwamsamat', 'ability; talent; capability'),
    (605, 'ทฤษฎี
thritsadi', 'theory; doctrine; hypothesis'),
    (606, 'พวกเขา
phuakkhao', 'they; them'),
    (607, 'เกษตร
kaset', 'field; land; farmland'),
    (608, 'ภาษี
phasi', 'tax; duty'),
    (609, 'นักเรียน
nakrian', 'student; scholar; undergraduate'),
    (610, 'โทษ
thot', 'punishment; blame; harm'),
    (611, 'ไกล
klai', 'long; far; remotely'),
    (612, 'ตกลง
toklong', 'agree; consent; accord'),
    (613, 'ถูกต้อง
thuktong', 'be correct; be right; be accurate'),
    (614, 'รอง
rong', 'deputy; second; to support; to receive'),
    (615, 'แทบ
thaep', 'just about; almost; nearly'),
    (616, 'หมู่บ้าน
muban', 'village'),
    (617, 'ปลาย
plai', 'point; tip; tail'),
    (618, 'หน่วย
nuai', 'last digit; last figure; group'),
    (619, 'ไฟ
fai', 'fire; flame; blaze'),
    (620, 'เตรียม
triam', 'get ready; make ready; prepare'),
    (621, 'ประเด็น
praden', 'point; issue; aspect'),
    (622, 'คำสั่ง
khamsang', 'word of command; order; command'),
    (623, 'หนี
ni', 'avoid; escape; flee'),
    (624, 'มาตรฐาน
matthan', 'standard; criterion'),
    (625, 'ติดต่อ
titto', 'get in touch with; make contact with; associate with'),
    (626, 'เจริญ
charoen', 'recite a prayer; grow; progress'),
    (627, 'สังเกต
sangket', 'see; note; notice'),
    (628, 'วิชา
wicha', 'branch of knowledge; science; technology'),
    (629, 'หนัก
nak', 'a lot; much; hard'),
    (630, 'จิตใจ
chitchai', 'mind; heart; spirit: mood'),
    (631, 'สำนัก
samnak', 'school; college; institute'),
    (632, 'อย่างไรก็ตาม
yangraikotam', 'but; however; nevertheless'),
    (633, 'อากาศ
akat', 'air; space; weather'),
    (634, 'ประสบ
prasop', 'find; face; meet'),
    (635, 'เจตนา
chettana', 'intention; to intend; deliberately'),
    (636, 'เรื่อย
rueai', 'continuously; steadily; casually'),
    (637, 'เลือด
lueat', 'blood line; blood relation; blood'),
    (638, 'องค์กร
ongkon', 'body; unit; organization'),
    (639, 'ชา
cha', 'tea; feel numb; feel senseless'),
    (640, 'ดำเนิน
damnoen', 'to proceed; to conduct; to continue'),
    (641, 'แสน
saen', 'hundred thousand; very; extremely'),
    (642, 'คอย
khoi', 'wait; await'),
    (643, 'คนใน
khonnai', 'member; insider'),
    (644, 'ข้าราชการ
kharatchakan', 'government officer; government employee'),
    (645, 'สรุป
sap', 'make a summary; in brief; sum up'),
    (646, 'ลอง
long', 'try; taste; sample'),
    (647, 'เสื้อ
suea', 'T-shirt; upper-body clothes; shirt'),
    (648, 'น้ำมัน
namman', 'oil; gasoline'),
    (649, 'แข่งขัน
khaengkhan', 'race; contest; compete'),
    (650, 'ห้าม
ham', 'ban; forbid; prohibit'),
    (651, 'สบาย
sabai', 'with ease; be comfortable; be well'),
    (652, 'งบประมาณ
ngoppraman', 'statement; budget; estimate'),
    (653, 'สื่อสาร
suesan', 'to communicate; communication'),
    (654, 'ช่าง
chang', 'engineer; mechanic; technician'),
    (655, 'ในขณะที่
naikhanathi', 'as; when; while'),
    (656, 'ทีม
thim', 'team; group'),
    (657, 'คล้าย
khlai', 'look alike; similar; alike'),
    (658, 'ขา
kha', 'card partner; foot; leg'),
    (659, 'ทรัพย์สิน
sapsin', 'property; capital; asset'),
    (660, 'ภาวะ
phawa', 'state; position; situation'),
    (661, 'วรรค
wak', 'pause in writing; space; gap'),
    (662, 'ดิน
din', 'land; ground; earth'),
    (663, 'สวน
suan', 'park; garden; plantation'),
    (664, 'ยาย
yai', 'grandmother; grandma; grandmama'),
    (665, 'มุม
mum', 'corner; angle; nook'),
    (666, 'ฟ้า
fa', 'blue; sky; heaven'),
    (667, 'สงสัย
songsai', 'to be suspicious; be suspicious; wonder'),
    (668, 'ลา
la', 'donkey; say goodbye; say au revoir'),
    (669, 'กว้าง
kwang', 'be wide; be broad; be vast'),
    (670, 'เบา
bao', 'light; soft; quiet; to ease'),
    (671, 'สั้น
san', 'in a nutshell; in brief; short'),
    (672, 'สื่อ
sue', 'means (of communication); a form of communication; vehicle'),
    (673, 'บ้า
ba', 'crazy; mad; obsessed with'),
    (674, 'เล่ม
lem', 'numerative noun for books, knives, swords, etc'),
    (675, 'ชม
chom', 'see; look; watch'),
    (676, 'แปลก
plaek', 'be strange; be odd; strange'),
    (677, 'พัน
phan', 'thousand; involve; bind'),
    (678, 'จำกัด
chamkat', 'limit; restrict; confine'),
    (679, 'สาเหตุ
sahet', 'cause; reason; determinant'),
    (680, 'รา
ra', 'mold; fungus; mould'),
    (681, 'กล้า
kla', 'young plant; strong; bold'),
    (682, 'ลำดับ
lamdap', 'step; sequence; put in order'),
    (683, 'แนวทาง
naeothang', 'way; mean; course'),
    (684, 'ชวน
chuan', 'persuade; induce'),
    (685, 'ศพ
sop', 'dead body; remains; stiff'),
    (686, 'อันเป็น
anpen', 'which is; being; as'),
    (687, 'พลัง
phlang', 'might; power; force'),
    (688, 'ลืม
luem', 'slip one''s memory; leave behind; forget'),
    (689, 'บัญชี
banchi', 'account book; account; debt'),
    (690, 'ธรรมดา
thammada', 'common; usually; regular'),
    (691, 'แม้แต่
maetae', 'even'),
    (692, 'ยอด
yot', 'the highest point; a total amount; top'),
    (693, 'ทั้งหลาย
thanglai', 'all over; many; every'),
    (694, 'นายกรัฐมนตรี
naikratthamontri', 'prime minister; PM; chancellor'),
    (695, 'เกินไป
koenpai', 'over; too much; excessively'),
    (696, 'ย้าย
yai', 'change; move; rock'),
    (697, 'เอกสาร
eksan', 'paper; document'),
    (698, 'ทำหน้าที่
thamnathi', 'be function of; do duty; perform'),
    (699, 'บันทึก
banthuek', 'note; memo; memorandum'),
    (700, 'คราว
khrao', 'time; old tom-cat; age'),
    (701, 'พื้น
phuen', 'ground; floor; surface'),
    (702, 'เอกชน
ekkhon', 'person; individual; private'),
    (703, 'ดำรง
damrong', 'support; continue; remain'),
    (704, 'ปริมาณ
pariman', 'number; amount; quantity'),
    (705, 'เที่ยว
thiao', 'time; trip; make a trip'),
    (706, 'แนวคิด
naeokhit', 'thought; idea; concept'),
    (707, 'กรรม
kam', 'wrong-doing; doing; action'),
    (708, 'ไหล
lai', 'root; eel; flow'),
    (709, 'เช้า
chao', 'morning; forenoon'),
    (710, 'โดน
don', 'bump against; hit; touch'),
    (711, 'นก
nok', 'bird; fowl'),
    (712, 'หนี้
ni', 'debt; liability; obligation'),
    (713, 'ทุน
thun', 'capital; investment; fund'),
    (714, 'พ่อแม่
phomae', 'parents'),
    (715, 'ศูนย์
sun', 'nothing; heart; center'),
    (716, 'กา
ka', 'make a mark; make a sign; put a cross on'),
    (717, 'ช้า
cha', 'be slow; be sluggish; behind time'),
    (718, 'กี่
ki', 'how much; how many; loom'),
    (719, 'เรียบร้อย
riaproi', 'be neat and tidy; be in good order; be polite'),
    (720, 'ไร้
rai', 'be devoid of; be without; lack'),
    (721, 'ลุก
luk', 'be in flames; get to one''s feet; get up'),
    (722, 'กล่าวถึง
klaothueng', 'refer to; speak of; talk about'),
    (723, 'สถาน
sathan', 'way; state; place'),
    (724, 'องค์
ong', 'part of body; organ'),
    (725, 'เรียนรู้
rianru', 'read up; mug up; study'),
    (726, 'เดี๋ยว
diao', 'for fear of; for a while; a minute'),
    (727, 'ชิ้น
chin', 'part; bit; piece'),
    (728, 'สถานการณ์
sathankan', 'state; situation; condition'),
    (729, 'รัฐธรรมนูญ
ratthathammun', 'constitution'),
    (730, 'คำตอบ
khamtop', 'answer; key; response'),
    (731, 'ค่อนข้าง
khonkhang', 'rather; somewhat'),
    (732, 'งาม
ngam', 'be beautiful; be pleasing; be satisfying'),
    (733, 'อันตราย
antrai', 'danger; hazard'),
    (734, 'ประกอบด้วย
prakopduai', 'to consist of; to comprise'),
    (735, 'พิมพ์
phim', 'to print; to type; mold; pattern'),
    (736, 'พื้นฐาน
phuenthan', 'base; bottom; primary'),
    (737, 'อ่อน
on', 'be young; be tender; be malleable'),
    (738, 'สม
som', 'be well matched; be suitable for each other'),
    (739, 'กอง
kong', 'pile; division; unit; to stack'),
    (740, 'ดวง
duang', 'numerative noun for things; spot; circle'),
    (741, 'ป้า
pa', 'aunt'),
    (742, 'มั่นคง
mankhong', 'be secure; be stable; be firm'),
    (743, 'เท่ากับ
thaokap', 'be equal to; be equivalent to; be comparable'),
    (744, 'ฝน
fon', 'rain; to sharpen; to rub'),
    (745, 'ตะวันตก
tawantok', 'the Occident; the west; west'),
    (746, 'ความต้องการ
khwamtongkan', 'want; need; demand'),
    (747, 'นคร
nakhon', 'city; town'),
    (748, 'ซ้ำ
sam', 'repeatedly'),
    (749, 'ชั่วโมง
chuamong', 'hour'),
    (750, 'หลวง
luang', 'of the court or crown; great; big'),
    (751, 'ฆ่า
kha', 'cross out; kill; murder'),
    (752, 'สามี
sami', 'husband'),
    (753, 'พร้อมกับ
phromkap', 'together with'),
    (754, 'ประสบการณ์
prasopkan', 'experience'),
    (755, 'ภายใต้
phaitai', 'under; beneath; underneath'),
    (756, 'ลึก
luek', 'be deep; deep; deeply'),
    (757, 'ยาม
yam', 'time; period; security guard'),
    (758, 'ศิลปะ
sinlapa', 'artistic work; art; arts'),
    (759, 'สิ่งแวดล้อม
singwaetlom', 'environment; surroundings'),
    (760, 'งั้น
ngan', 'in other ways; if not; or else'),
    (761, 'เป้าหมาย
paomai', 'bull''s eye; goal; purpose'),
    (762, 'กาย
kai', 'body; physical form'),
    (763, 'สุขภาพ
sukphap', 'health; well-being'),
    (764, 'นิ่ง
ning', 'calm; serene; tranquil'),
    (765, 'แฟน
faen', 'boyfriend or girlfriend; one''s beloved; beloved person'),
    (766, 'ส่งผล
songphon', 'impact; influence; affect'),
    (767, 'อี
i', 'word used on front of a woman''s name'),
    (768, 'ชี้
chi', 'point out; show; point'),
    (769, 'ครบ
khrop', 'in full; all; completely'),
    (770, 'ชายหนุ่ม
chainum', 'young man; young male; youth'),
    (771, 'พระเจ้า
phrachao', 'God; Saviour'),
    (772, 'ผู้ใหญ่
phuyai', 'adult; elder; person in authority'),
    (773, 'ตั้งใจ
tangchai', 'to intend; to concentrate; deliberately'),
    (774, 'แต่ง
taeng', 'to compose; to dress; to decorate'),
    (775, 'อย่างยิ่ง
yangying', 'very much; extremely; considerably'),
    (776, 'เกาะ
ko', 'island; to cling; to hold on'),
    (777, 'เงื่อนไข
ngueankhai', 'term; agreement; condition'),
    (778, 'ปลอดภัย
plotphai', 'be out of danger; be safe; be secure'),
    (779, 'มหา
maha', 'great; large'),
    (780, 'แท้จริง
thaeching', 'in fact; in reality; as a matter of fact'),
    (781, 'อนาคต
anakhot', 'future'),
    (782, 'แต่งตั้ง
taengtang', 'name; appoint'),
    (783, 'ประสิทธิภาพ
prasitthiphap', 'ability; capacity; efficiency'),
    (784, 'เปิดเผย
poetphoei', 'to reveal; to disclose; open'),
    (785, 'ประวัติศาสตร์
prawattisat', 'history'),
    (786, 'สมบูรณ์
sombun', 'be perfect; be complete; completely'),
    (787, 'เปรียบเทียบ
priapthiap', 'draw a comparison between; compare'),
    (788, 'สาขา
sakha', 'branch; field; discipline'),
    (789, 'ชัย
chai', 'win; success; victory'),
    (790, 'พ้น
phon', 'be past; be exempt from; be free from'),
    (791, 'เงียบ
ngiap', 'be silent; be quiet; be still'),
    (792, 'แต่งงาน
taengngan', 'be married; get married; marry'),
    (793, 'เยอะ
yoe', 'much more; far more; much'),
    (794, 'ฝัน
fan', 'imagine; dream; fancy'),
    (795, 'กรุง
krung', 'city; capital; metropolis'),
    (796, 'ปลูก
pluk', 'set up; build; grow'),
    (797, 'ลม
lom', 'swift land crab; fall; wind'),
    (798, 'ฐาน
than', 'position; base; standard'),
    (799, 'มติ
mati', 'resolution'),
    (800, 'โทรศัพท์
thorasap', 'phone; telephone'),
    (801, 'ฝึก
fuek', 'train; exercise; drill'),
    (802, 'ละคร
lakhon', 'show; play; stage performance'),
    (803, 'แม้ว่า
maeo', 'even if'),
    (804, 'แปล
plae', 'translate; interpret; decode'),
    (805, 'พลังงาน
phlangngan', 'energy'),
    (806, 'นั่นเอง
nan-eng', 'there; sure enough'),
    (807, 'ผลงาน
phonngan', 'work; result; achievement'),
    (808, 'สูงสุด
sungsut', 'most excellent; sky-high; highest'),
    (809, 'ผลกระทบ
phonkrathop', 'impact; effect; consequence'),
    (810, 'ท้องถิ่น
thongthin', 'area; region; locality'),
    (811, 'ต่อเนื่อง
tonueang', 'carry on; go on; keep on'),
    (812, 'ขณะ
khana', 'in the meantime; while; meanwhile'),
    (813, 'อาคาร
akhan', 'house; building; structure'),
    (814, 'ชัด
chat', 'clearly; obviously; explicitly'),
    (815, 'พอใจ
phochai', 'be pleased; be content; satisfy'),
    (816, 'ญาติ
yat', 'relations; folks; cousin'),
    (817, 'ข้าม
kham', 'leave out; pass over; jump over'),
    (818, 'ตี
ti', 'to hit; to strike; to interpret'),
    (819, 'รวดเร็ว
ruatreo', 'be fast; be rapid; be quick'),
    (820, 'ท่า
tha', 'landing place; port; manner'),
    (821, 'เหล่านั้น
laonan', 'they'),
    (822, 'สอบ
sop', 'take a test; take an exam; test'),
    (823, 'สมเด็จ
somdet', 'His Majesty; Her Majesty; majesty'),
    (824, 'นาที
nathi', 'minute'),
    (825, 'ให้การ
haikan', 'to testify; to give evidence; to provide'),
    (826, 'รับรู้
rapru', 'be aware of; recognize; acknowledge'),
    (827, 'ข้า
kha', 'slave; servant; I'),
    (828, 'บุญ
bun', 'good deeds; goodness; merit'),
    (829, 'ซา
sa', 'let up; calm down; relief'),
    (830, 'ปรับปรุง
prapprung', 'make an adjustment; better; improve'),
    (831, 'โรง
rong', 'house; building'),
    (832, 'ข้อความ
khokhwam', 'message; text; passage'),
    (833, 'ทำลาย
thamlai', 'damage; destroy; demolish'),
    (834, 'สนิท
sanit', 'be close to; to be closely acquainted; to be very familiar'),
    (835, 'แถว
thaeo', 'line; area; district'),
    (836, 'เรื่องราว
rueangrao', 'story; account; narrative'),
    (837, 'เข้าสู่
khaosu', 'reach; approach; enter'),
    (838, 'กระจาย
krachai', 'spread; expand; extend'),
    (839, 'เถอะ
thoe', 'let us; let''s'),
    (840, 'พวกเรา
phuakrao', 'all of us; we; us'),
    (841, 'เพชร
phet', 'diamond'),
    (842, 'ดอก
dok', 'flower; interest; decorative pattern'),
    (843, 'โรงพยาบาล
rongphayaban', 'hospital'),
    (844, 'ประโยค
prayok', 'sentence; clause'),
    (845, 'ความเชื่อ
khwamchuea', 'trust; belief; fait'),
    (846, 'กลิ่น
klin', 'smell; scent; odor'),
    (847, 'พืช
phuet', 'plant; vegetation'),
    (848, 'ก่อให้เกิด
kohaikoet', 'lead to; result in; bring about'),
    (849, 'นักศึกษา
naksueksa', 'student; scholar; undergraduate'),
    (850, 'ห่าง
hang', 'be different; be dissimilar; separate oneself from'),
    (851, 'แนะนำ
nanam', 'introduce'),
    (852, 'ต่อไปนี้
topaini', 'next; following; in future'),
    (853, 'เพิ่มเติม
phoemtoem', 'add; increase; raise'),
    (854, 'บัญญัติ
banyat', 'law; act; regulation'),
    (855, 'แถม
thaem', 'give in addition; give an extra amount; give something extra'),
    (856, 'หลักการ
lakkan', 'principle'),
    (857, 'เท้า
thao', 'foot; speak of; lean on'),
    (858, 'ล้วน
luan', 'all; completely; totally'),
    (859, 'แผ่นดิน
phaendin', 'country; land; ground'),
    (860, 'ตลอดจน
talotchon', 'and; along with; as well as'),
    (861, 'ภัย
phai', 'risk; threat; danger'),
    (862, 'สัมผัส
samphat', 'to touch; sense; contact; rhyme'),
    (863, 'วิชาชีพ
wichachip', 'career; occupation; profession'),
    (864, 'ที่ไหน
thihai', 'which place; where'),
    (865, 'วัตถุ
watthu', 'stuff; material; object'),
    (866, 'แง่
ngae', 'point of view; game; corner'),
    (867, 'หู
hu', 'handle; ear; loop'),
    (868, 'สมอง
samong', 'head; brain; intelligence'),
    (869, 'แขน
khaen', 'arm; limb'),
    (870, 'เติบโต
toepto', 'grow; progress; develop'),
    (871, 'ธนาคาร
thanakhan', 'bank'),
    (872, 'เพียงแต่
phiangtae', 'but; just; only'),
    (873, 'ดนตรี
dontri', 'music'),
    (874, 'เก่ง
keng', 'be expert; be proficient; be good at'),
    (875, 'โบราณ
boran', 'ancient; antique; antiquity'),
    (876, 'ลูกค้า
lukkha', 'regular; customer; client'),
    (877, 'ทำนอง
thamnong', 'way; style; manner'),
    (878, 'หิน
hin', 'rock; stone; boulder'),
    (879, 'ไอ
ai', 'steam; vapour; cough'),
    (880, 'ต่อสู้
tosu', 'fight; battle; struggle'),
    (881, 'หมู่
mu', 'group; category; village'),
    (882, 'สะดวก
saduak', 'be easy to; be convenient; be comfortable'),
    (883, 'แสง
saeng', 'light; ray; beam'),
    (884, 'เอ่ย
iya', 'say; speak; mention'),
    (885, 'กระแส
krasae', 'stream of water; way; course'),
    (886, 'ยืนยัน
yuenyan', 'tell firmly; confirm; assure'),
    (887, 'ออกแบบ
okbaep', 'design'),
    (888, 'สำเร็จ
samret', 'complete; finish; achieve'),
    (889, 'ลูกจ้าง
lukchang', 'job-holder; hand; staff member'),
    (890, 'บางที
bangthi', 'maybe; sometimes; perhaps'),
    (891, 'บรรดา
banda', 'all; whole; totality'),
    (892, 'ก่อ
ko', 'to build; to start; to cause'),
    (893, 'รุนแรง
runraeng', 'be severe; be violent; be vicious'),
    (894, 'คาด
khat', 'guess; expect; belt'),
    (895, 'จากนั้น
chaknan', 'after that; then'),
    (896, 'ติดตาม
tittam', 'to follow; to track; to monitor'),
    (897, 'หายใจ
haichai', 'breathe'),
    (898, 'คุณสมบัติ
khunsombat', 'performance; property; quality'),
    (899, 'นำเข้า
namkhao', 'bring in; introduce; import'),
    (900, 'หวาน
wan', 'sweet; sweet-sounding'),
    (901, 'สมควร
somkhuan', 'ought to; should; properly'),
    (902, 'อาทิตย์
athit', 'week; sun; Sunday'),
    (903, 'กระทบ
krathop', 'collide with; strike against; bump against'),
    (904, 'คัน
khan', 'itchy; classifier for vehicles and long-handled objects'),
    (905, 'ประชาธิปไตย
prachathipatai', 'democracy'),
    (906, 'เรียกร้อง
riakrong', 'call for; cry out for; make a demand for'),
    (907, 'ห่วง
huang', 'to worry; loop; ring'),
    (908, 'เกษตรกร
kasetkon', 'farmer; agriculturist'),
    (909, 'ราว
rao', 'about; around; approximately'),
    (910, 'มิใช่
michai', 'not; no'),
    (911, 'กระเป๋า
krapao', 'bag; shopping bag; pocket'),
    (912, 'อิสระ
isara', 'free; independent; liberal'),
    (913, 'โรงแรม
rongraem', 'hotel; motel; hostel'),
    (914, 'คอ
kho', 'neck; throat; enthusiast'),
    (915, 'พันธุ์
phan', 'species; breed; variety'),
    (916, 'เสด็จ
sadet', 'His/Her Highness; personal pronoun for the king or royal personages; go'),
    (917, 'ชำระ
chamra', 'to pay; to settle; to clean'),
    (918, 'ฝรั่ง
frang', 'European and American; white man; guava'),
    (919, 'การเงิน
kanngoen', 'monetary matters; finance'),
    (920, 'สำรวจ
samruat', 'view; survey; explore'),
    (921, 'ยึด
yuet', 'to seize; to hold; to adhere'),
    (922, 'ย่อย
yoi', 'be divided; small; separate'),
    (923, 'เริ่มต้น
roemton', 'make a beginning; take the first step; first'),
    (924, 'เครื่องมือ
khrueangmue', 'equipment; tool; instrument'),
    (925, 'สนุก
sanuk', 'have a good time; be enjoyable; be funny'),
    (926, 'ท้าย
thai', 'last; end; final'),
    (927, 'ปฏิเสธ
patiset', 'decline; refuse; deny'),
    (928, 'ภายหลัง
phailang', 'next; following days; later'),
    (929, 'อุปกรณ์
upakon', 'equipment; tool; instrument'),
    (930, 'วิทยาศาสตร์
witthayasat', 'science; scientific'),
    (931, 'รับรอง
raprong', 'to certify; to guarantee; to welcome'),
    (932, 'โดยตรง
doitrong', 'directly'),
    (933, 'โรงงาน
rongngan', 'plant; factory; workshop'),
    (934, 'มาตรการ
mattkan', 'measure'),
    (935, 'รัฐมนตรี
ratthamontri', 'minister; cabinet minister'),
    (936, 'ผลประโยชน์
phonprayot', 'benefit; advantage; profit'),
    (937, 'ตื่น
tuen', 'to wake up; alert; excited'),
    (938, 'บิน
bin', 'fly'),
    (939, 'ขั้นตอน
khanton', 'step; procedure'),
    (940, 'ทา
tha', 'paint; coat'),
    (941, 'ยิง
ying', 'fire; shoot'),
    (942, 'สงคราม
songkhram', 'war'),
    (943, 'องค์การ
ongkan', 'organization; agency'),
    (944, 'จัดทำ
chattham', 'do; make'),
    (945, 'ดึง
dueng', 'pull; draw; drag'),
    (946, 'พยาบาล
phayaban', 'nurse; to care for; nursing'),
    (947, 'คุ้มครอง
khumkhrong', 'protect; guard; defend'),
    (948, 'หยิบ
yip', 'to pick up; to take'),
    (949, 'ท่องเที่ยว
thongthiao', 'go sightseeing; travel; tour'),
    (950, 'กรอบ
krop', 'frame; border; framework'),
    (951, 'กะ
ka', 'to estimate; to plan; shift'),
    (952, 'สหรัฐอเมริกา
saharattamerika', 'United States of America'),
    (953, 'ยุโรป
yurop', 'Europe'),
    (954, 'คะแนน
khanaen', 'point; mark; score'),
    (955, 'เจ็บ
chep', 'to hurt; painful; injured'),
    (956, 'พลาง
phlang', 'in the meantime; for a while; at the same time'),
    (957, 'กล่าวคือ
klaokhue', 'in other words; that is; that is to say'),
    (958, 'คำพูด
khamphut', 'words; speech; discourse'),
    (959, 'คุณค่า
khunkha', 'worth; value'),
    (960, 'ประเมิน
pramoen', 'estimate; assess; evaluate'),
    (961, 'ปรึกษา
prueksa', 'confer with; take counsel with; take/seek advice'),
    (962, 'พอดี
phodi', 'exactly; just right; to fit'),
    (963, 'จัดตั้ง
chattang', 'set up; establish, form, organize'),
    (964, 'กฎ
kot', 'law; rule; regulation'),
    (965, 'แล
lae', 'and; to look; to see'),
    (966, 'จ้าง
chang', 'hire; employ'),
    (967, 'ม้า
ma', 'horse; bench; pony'),
    (968, 'หอม
hom', 'fragrant; aromatic; shallot'),
    (969, 'อย่างน้อย
yangnoi', 'at least; minimally'),
    (970, 'ช่อง
chong', 'hole; cavity'),
    (971, 'วัตถุประสงค์
watthuprasong', 'goal; purpose; object'),
    (972, 'คา
kha', 'to remain; to be stuck; lodged in'),
    (973, 'เหมือนกับ
mueankap', 'as; such as; as if'),
    (974, 'เชิญ
choen', 'ask; bid welcome; invite'),
    (975, 'นิด
nit', 'a little; a bit; little'),
    (976, 'จังหวะ
changwa', 'pattern of sounds or movements; chance; opportunity'),
    (977, 'มองเห็น
monghen', 'catch sight of; see; sight'),
    (978, 'สะท้อน
sathon', 'reflect; echo; reflex'),
    (979, 'หนังสือพิมพ์
nangsuephim', 'press; paper; newspaper'),
    (980, 'รอย
roi', 'mark; track; path'),
    (981, 'อำเภอ
amphoe', 'district; amphur'),
    (982, 'ตาราง
tarang', 'list; table; schedule'),
    (983, 'ดอกไม้
dokmai', 'flower; blossom'),
    (984, 'แตก
taek', 'be in bud; break; clearly'),
    (985, 'พุทธ
phuttha', 'Buddha'),
    (986, 'ขน
khon', 'down; hair; fur'),
    (987, 'แหละ
lae', 'particle used at the end of a statement to emphasize it'),
    (988, 'ชนบท
chonbot', 'the country; up-country; rural areas'),
    (989, 'วิชาการ
wichakan', 'academic matter; technical matter; technical'),
    (990, 'จำเลย
chamloei', 'defendant; accused person'),
    (991, 'ค่าใช้จ่าย
khachaichai', 'charge; fee; consumption'),
    (992, 'เล็กน้อย
leknoi', 'a little; a bit; minor'),
    (993, 'นาม
nam', 'name; title; noun'),
    (994, 'เคลื่อนไหว
khlueanwai', 'move; shift'),
    (995, 'ถอน
thon', 'secede from; pull up; pull out'),
    (996, 'ที่ตั้ง
thitang', 'site; position; situation'),
    (997, 'ล้าง
lang', 'clean; wash clothes; scrub'),
    (998, 'จนกระทั่ง
chankrathang', 'until; till'),
    (999, 'ส่งออก
song-ok', 'send abroad; export'),
    (1000, 'แผ่น
phaen', 'plate; sheet')
)
INSERT INTO knowledge_flash_cards (user_id, subject, front, back)
SELECT 'default', 'thai', seed.front, seed.back
FROM thai_seed AS seed
WHERE NOT EXISTS (
  SELECT 1
  FROM knowledge_flash_cards AS existing
  WHERE existing.user_id = 'default'
    AND existing.subject = 'thai' COLLATE NOCASE
    AND existing.front = seed.front COLLATE NOCASE
)
ORDER BY seed.seed_rank;
