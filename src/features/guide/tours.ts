// The tutorials (Yasser, 19 December 2026: "put a tutorial for every page we have (planet); the most important one, and I
// want it detailed, is the projects"). Each step points at a part of the page (a CSS selector) and says what it is and
// what to do with it, in Arabic and English. A step whose part is not on the page shows in the middle of the screen,
// or is skipped when it is `optional` (a part only some jobs have).
//
// The projects tour is one walk through four places: the projects galaxy, one project's tracks, one track's tasks and
// the project's full task system. It moves between them by itself (`page`), opening the first project and track it
// finds, so it works on any account.

/** [Arabic, English]. */
export type Pair = readonly [string, string];

/** Where a step lives: one of the projects tour's places, or any other page (by its menu key). */
export type Place = "galaxy" | "project" | "track" | "board" | "task" | string;

export interface Step {
  place: Place;
  /** The part to light up; none = a note in the middle. */
  target?: string;
  title: Pair;
  body: Pair;
  /** Skip the step when its part isn't on the page (a part only some jobs or some data have). */
  optional?: boolean;
  /** Clicked before the step shows (to open what the step talks about). */
  click?: string;
}

export interface Tour {
  key: string;
  title: Pair;
  steps: Step[];
}

/** The top bar, the same on every page: told once, at the start of the projects tour. */
const TOP_BAR: Step[] = [
  {
    place: "galaxy",
    target: ".galaxy-where",
    title: ["أين أنت الآن", "Where you are"],
    body: [
      "هذا كوكب الصفحة التي أنت فيها. اضغطه في أي وقت لتفتح خريطة المجرة، ومنها تنتقل إلى أي كوكب: لوحة التحكم، المحادثات، الأداء وغيرها.",
      "The planet of the page you are on. Press it any time to open the galaxy map and jump to any other planet: the dashboard, chat, performance and more.",
    ],
  },
  {
    place: "galaxy",
    target: "[data-guide=search] > *",
    title: ["البحث السريع", "Quick search"],
    body: [
      "ابحث عن مشروع أو مهمة أو شخص أو محادثة من أي صفحة. الاختصار: Ctrl + K.",
      "Find a project, task, person or chat from any page. Shortcut: Ctrl + K.",
    ],
  },
  {
    place: "galaxy",
    target: "[data-guide=bell] > *",
    title: ["الإشعارات", "Notifications"],
    body: [
      "كل ما يخصّك: مهمة أُسندت إليك، تعليق ذكرك فيه أحد، طلب اعتماد، إعلان جديد. الرقم الأحمر هو غير المقروء.",
      "Everything about you: a task given to you, a mention, an approval request, a new announcement. The red number is what you haven't read.",
    ],
  },
  {
    place: "galaxy",
    target: "[data-guide=account]",
    title: ["حسابك", "Your account"],
    body: [
      "صورتك وملفك، اللغة (عربي أو إنجليزي)، شكل الموقع وألوانه، والخروج.",
      "Your picture and profile, the language (Arabic or English), the site's look and colours, and signing out.",
    ],
  },
  {
    place: "galaxy",
    target: "[data-guide=history]",
    title: ["رجوع وتقدّم", "Back and forward"],
    body: ["تعود إلى الصفحة السابقة أو تتقدّم، مثل المتصفح تماماً (Alt + ←).", "Go back to the page before, or forward again, like the browser (Alt + ←)."],
  },
];

export const PROJECTS_TOUR: Tour = {
  key: "projects",
  title: ["شرح المشاريع والمهام", "Projects and tasks, step by step"],
  steps: [
    // 1. The projects galaxy.
    {
      place: "galaxy",
      title: ["أهلاً بك في مجرّة المشاريع", "Welcome to the projects galaxy"],
      body: [
        "الموقع كلّه مجرّة: كل كوكب صفحة. أنت الآن في كوكب المشاريع، وكل كوكب صغير حوله مشروع من مشاريع الشركة. سنمشي معاً من المشروع إلى المحور، ثم المهمة، ثم المهام الفرعية.",
        "The whole site is a galaxy: each planet is a page. You are on the projects planet, and each small planet around it is one of the company's projects. Together we'll go from a project to a track, then a task, then its sub-tasks.",
      ],
    },
    ...TOP_BAR,
    {
      place: "galaxy",
      target: "a.galaxy-planet.is-moon, main ul li",
      title: ["كل كوكب صغير مشروع", "Each small planet is a project"],
      body: [
        "تحت اسمه حالته ونسبة إنجازه. مرّر الفأرة فوقه لترى المتأخر ومن يديره وموعد نهايته، واضغطه لتدخل المشروع.",
        "Under its name: its state and how much is done. Hover to see what's late, who runs it and when it ends; press it to go in.",
      ],
    },
    {
      place: "galaxy",
      target: "[data-guide=project-dock]",
      title: ["اختر ما تراه", "Choose what you see"],
      body: [
        "الكل، النشطة، المتوقفة، التي تحتاج إلى قرار، أو المكتملة. ومن هنا يضيف المدير مشروعاً جديداً أو يبدأ من قالب جاهز.",
        "All, active, paused, needing a decision, or completed. Managers also add a new project here, or start one from a template.",
      ],
      optional: true,
    },
    // 2. One project: its tracks.
    {
      place: "project",
      target: ".pos-head h1",
      title: ["داخل المشروع", "Inside a project"],
      body: [
        "فتحنا أول مشروع. فوق الاسم رمزه وحالته، و«كل المشاريع» يعيدك إلى المجرة. الزر Esc يفعل الشيء نفسه.",
        "We opened the first project. Above its name: its code and state; \"All projects\" takes you back to the galaxy. Esc does the same.",
      ],
    },
    {
      place: "project",
      target: ".pos-seg",
      title: ["طريقتان لرؤية العمل", "Two ways to see the work"],
      body: [
        "«المحاور»: أعمال المشروع الكبيرة، كل محور كوكب. «الحالة»: المهام مجمّعة حسب حالتها (جديدة، قيد التنفيذ، مكتملة…) مع شريط لاختيار محور واحد.",
        "\"Tracks\": the project's big areas of work, each a planet. \"Status\": the tasks grouped by status (new, in progress, done…), with chips to pick one track.",
      ],
    },
    {
      place: "project",
      target: ".ep-sky .ep-core",
      title: ["المشروع في المركز", "The project in the centre"],
      body: [
        "الدائرة في الوسط هي المشروع، ونسبتها ما أُنجز من كل مهامه. الخطوط تصله بمحاوره.",
        "The circle in the middle is the project; its number is how much of all its tasks is done. The lines join it to its tracks.",
      ],
      optional: true,
    },
    {
      place: "project",
      target: ".ep-sky .ep-planet",
      title: ["المحور: جزء كبير من المشروع", "A track: one big part of the project"],
      body: [
        "مثل «الدفع» أو «لوحة الموظفين». يكبر الكوكب كلما كثرت مهامه، وحلقته الملوّنة ما أُنجز منه، والأحمر عدد المتأخر. مرّر الفأرة فوقه لترى وصفه والمسؤول عنه ومن يعمل فيه والمهام الفرعية، واضغطه لتدخله.",
        "Like \"Payments\" or \"Staff board\". The planet grows with its tasks, its coloured ring is how much is done, the red is what's late. Hover to see its description, owner, people and sub-tasks; press it to go in.",
      ],
      optional: true,
    },
    {
      place: "project",
      target: ".ep-sky .ep-add",
      title: ["محور جديد", "A new track"],
      body: [
        "مدير المشروع وقادة الفرق يضيفون محوراً: اسمه، وصفه، لونه، المسؤول عنه، وتاريخا البدء والانتهاء. المهام التي لم توضع في محور تظهر في كوكب «بلا محور».",
        "The project's manager and team leaders add a track: its name, description, colour, owner, start and end. Tasks in no track gather on the \"No track\" planet.",
      ],
      optional: true,
    },
    // 3. One track: its tasks and their sub-tasks.
    {
      place: "track",
      target: ".ep-crumb",
      title: ["داخل المحور", "Inside a track"],
      body: [
        "دخلنا أول محور. اسمه ولونه هنا، و«كل المحاور» يعيدك إلى المشروع.",
        "We went into the first track. Its name and colour are here; \"All tracks\" takes you back to the project.",
      ],
    },
    {
      place: "track",
      target: ".ep-planet",
      title: ["كل كوكب هنا مهمة", "Each planet here is a task"],
      body: [
        "لونه لون حالته، والأقمار الصغيرة حوله مهامه الفرعية: القمر المضيء منجز. المتأخر والأهم يظهر أولاً. اضغط المهمة لتفتح تفاصيلها.",
        "Its colour is its status, and the small moons around it are its sub-tasks: a lit moon is done. Late and urgent ones come first. Press a task to open it.",
      ],
      optional: true,
    },
    {
      place: "track",
      target: ".ep-panel",
      click: ".ep-planet",
      title: ["تفاصيل المهمة", "The task's details"],
      body: [
        "اخترنا أول مهمة: رمزها وحالتها، المسؤول عنها، موعد تسليمها وأولويتها. ومن هنا تنقلها إلى محور آخر أو تخرجها منه (لمن يحق له التعديل).",
        "We chose the first task: its code and status, who it's given to, its due day and priority. From here you also move it to another track or out of it (if you may edit it).",
      ],
      optional: true,
    },
    {
      place: "track",
      target: ".ep-panel .st",
      title: ["المهام الفرعية", "Sub-tasks"],
      body: [
        "خطوات المهمة الصغيرة. ضع علامة على المنجز، أضف خطوة جديدة من الحقل تحتها، أو احذفها بـ ×. الشريط يمتلئ مع كل علامة.",
        "The task's small steps. Tick what's done, add a step in the field below, or remove one with ×. The bar fills with every tick.",
      ],
      optional: true,
    },
    {
      place: "track",
      target: ".ep-panel .ep-task-actions",
      title: ["أكمل المهمة أو عدّلها", "Complete or edit the task"],
      body: [
        "حين تكتمل كل المهام الفرعية يظهر زر «اجعلها مكتملة» (أو «اطلب اعتماد الإكمال» لمن يحتاج موافقة المدير). «عرض كامل وتعديل» يفتح كل حقول المهمة، و«افتح صفحة المهمة» يأخذك إلى صفحتها: التعليقات، السجل، المرفقات والتبعيات.",
        "When every sub-task is ticked, \"Mark complete\" appears (or \"Ask to complete\" for those who need the manager's approval). \"Full view and edit\" opens every field of the task, and \"Open the task's page\" has its comments, history, files and dependencies.",
      ],
      optional: true,
    },
    {
      place: "track",
      target: ".ep-stage .ep-add, .ep-add",
      title: ["مهمة جديدة في المحور", "A new task in the track"],
      body: [
        "تفتح نافذة المهمة والمحور مختار فيها. ومن قائمة «المحور» فيها تختار محوراً آخر، أو «+ محور جديد…» لتصنع محوراً مع المهمة.",
        "Opens the task window with this track chosen. Its \"Track\" list lets you pick another, or \"+ New track…\" to make one with the task.",
      ],
      optional: true,
    },
    {
      place: "project",
      target: "[data-guide=full-system]",
      title: ["نظام المهام الكامل", "The full task system"],
      body: [
        "كل أدوات المشروع في صفحة واحدة: لوحة المهام، القائمة، الجدول الزمني، الدورات، الملفات، المحادثة، الأخطاء والإعدادات. لنفتحه.",
        "All of the project's tools on one page: the board, the list, the timeline, sprints, files, chat, bugs and settings. Let's open it.",
      ],
    },
    // 4. The full task system.
    {
      place: "board",
      target: ".gx-tabs",
      title: ["طرق العرض", "The views"],
      body: [
        "«المدار» يعيد عرض المهام كمدار، «لوحة المهام» أعمدة حسب الحالة، «قائمة» جدول تعدّل فيه مباشرة، و«الجدول الزمني» المهام على التقويم.",
        "\"Orbit\" shows the tasks as an orbit, \"Board\" as columns by status, \"List\" as a table you edit in place, and \"Timeline\" on a calendar.",
      ],
    },
    {
      place: "board",
      target: ".pos-tracks",
      title: ["اختر محوراً", "Pick a track"],
      body: ["اضغط محوراً لترى مهامه فقط، أو «كل المحاور» لتراها كلها. الرقم عدد مهام كل محور.", "Press a track to see only its tasks, or \"All tracks\" for all. The number is how many tasks each has."],
      optional: true,
    },
    {
      place: "board",
      target: ".bc-bar",
      title: ["ابحث وصفِّ", "Search and filter"],
      body: [
        "ابحث بالعنوان أو الرمز، «مهامي فقط»، كثافة البطاقات، وإضافة سريعة لمهمة بكتابة عنوانها ثم Enter.",
        "Search by title or code, \"Only mine\", card density, and a quick add: type a title and press Enter.",
      ],
      optional: true,
    },
    {
      place: "board",
      target: ".gx-lane",
      title: ["اسحب المهمة بين الأعمدة", "Drag a task between columns"],
      body: [
        "كل عمود حالة. اسحب البطاقة لتغيّر حالتها. الإيقاف والإلغاء يطلبان سبباً، والإكمال قد يحتاج اعتماد المدير.",
        "Each column is a status. Drag a card to change it. Blocking and cancelling ask for a reason, and completing may need the manager's approval.",
      ],
      optional: true,
    },
    {
      place: "board",
      target: "[data-guide=orbit-view]",
      title: ["العودة إلى المدار", "Back to the orbit"],
      body: ["يعيدك إلى عرض المشروع بالمحاور والمهام والمهام الفرعية.", "Takes you back to the project's tracks, tasks and sub-tasks."],
    },
    {
      place: "board",
      title: ["انتهى الشرح", "That's the tour"],
      body: [
        "هذا كل شيء: مشروع ← محور ← مهمة ← مهام فرعية. لكل كوكب شرحه: اضغط زر «؟» أعلى الصفحة متى شئت لتراه من جديد.",
        "That's it: project → track → task → sub-tasks. Every planet has its own tour: press the \"?\" button at the top any time to see it again.",
      ],
    },
  ],
};

/** The task page: one task in full. */
const TASK_TOUR: Tour = {
  key: "task",
  title: ["صفحة المهمة", "The task's page"],
  steps: [
    { place: "task", target: "main h1", title: ["المهمة كاملة", "The whole task"], body: ["عنوانها ورمزها وحالتها، ومسار الصفحة فوقها يعيدك إلى مشروعها.", "Its title, code and status; the path above takes you back to its project."] },
    { place: "task", target: "section[aria-labelledby=desc-title]", title: ["الوصف والمطلوب", "Description"], body: ["ما المطلوب بالضبط، كما كتبه من أنشأ المهمة.", "Exactly what is asked, as the person who made it wrote it."], optional: true },
    { place: "task", target: "section.st", title: ["المهام الفرعية", "Sub-tasks"], body: ["خطوات المهمة: ضع علامة على المنجز وأضف خطوات جديدة.", "The task's steps: tick what's done and add new ones."], optional: true },
    { place: "task", target: "section[aria-labelledby=deps-title]", title: ["التبعيات", "Dependencies"], body: ["المهام التي يجب أن تنتهي قبل هذه، والتي تنتظرها.", "The tasks that must finish before this one, and the ones waiting for it."], optional: true },
    { place: "task", target: "#task-log", title: ["التعليقات والسجل", "Comments and history"], body: ["ناقش المهمة واذكر زملاءك بـ @، وفي «السجل» كل ما تغيّر فيها ومن غيّره.", "Discuss the task and mention people with @; \"History\" shows every change and who made it."], optional: true },
  ],
};

/** One short tour for every other planet, by its menu key (shared/lib/access.ts NAV). */
const PAGE_TOURS: Tour[] = [
  {
    key: "dashboard",
    title: ["لوحة التحكم", "Dashboard"],
    steps: [
      { place: "dashboard", target: "main h1", title: ["لوحة التحكم", "The dashboard"], body: ["صورة الشركة في لحظة: ما يحتاج انتباهك اليوم، وأين العمل الآن.", "The company at a glance: what needs you today, and where the work is now."] },
      { place: "dashboard", target: "section[aria-labelledby=cb-today]", title: ["أهم ما الآن", "What matters now"], body: ["الأرقام التي تستحق نظرة: المتأخر، المتوقف، وما ينتظر قرارك.", "The numbers worth a look: late, blocked, and what waits for your decision."], optional: true },
      { place: "dashboard", target: "section[aria-labelledby=cb-plan]", title: ["المشاريع أمام خطتها", "Projects against their plan"], body: ["كل مشروع نشط: ما أُنجز مقابل ما كان يجب أن يُنجز حتى اليوم.", "Each active project: what is done against what should be done by today."], optional: true },
      { place: "dashboard", target: "section[aria-labelledby=attention-title]", title: ["تحتاج إلى قرار", "Need a decision"], body: ["المشاريع المتعثرة، اضغط أياً منها لتفتحه.", "The projects in trouble; press one to open it."], optional: true },
      { place: "dashboard", target: "section[aria-labelledby=teams-title]", title: ["مستوى الفرق", "Teams"], body: ["كيف يسير كل فريق، ورتّبها كما تشاء.", "How each team is doing; sort them as you like."], optional: true },
    ],
  },
  {
    key: "my-tasks",
    title: ["مهامي", "My tasks"],
    steps: [
      { place: "my-tasks", target: "main h1", title: ["مهامي", "My tasks"], body: ["كل المهام المسندة إليك أو التي تشارك فيها، من كل المشاريع، في مكان واحد.", "Every task given to you or that you help on, from every project, in one place."] },
      { place: "my-tasks", target: "main", title: ["ابدأ بالأهم", "Start with what matters"], body: ["المتأخرة والعاجلة أولاً. اضغط أي مهمة لتفتحها وتغيّر حالتها.", "Late and urgent first. Press a task to open it and change its status."] },
    ],
  },
  {
    key: "chat",
    title: ["المحادثات", "Chat"],
    steps: [
      { place: "chat", target: "main h1", title: ["المحادثات", "Chat"], body: ["رسائل الشركة: الفرق، المشاريع، والرسائل الخاصة.", "The company's messages: teams, projects and direct messages."] },
      { place: "chat", target: "nav.server-sky", title: ["الخوادم", "Servers"], body: ["كل نجمة خادم (مثل فريق أو قسم) فيه قنوات. اختر واحداً لتدخل قنواته.", "Each star is a server (a team or department) with channels. Pick one to see its channels."], optional: true },
      { place: "chat", target: ".chat-free", title: ["أدوات المحادثة", "Chat tools"], body: ["ابحث في الرسائل، ابدأ محادثة جديدة، واسحب الصور والملفات أو الصقها مباشرة في الرسالة.", "Search messages, start a new chat, and drop or paste pictures and files straight into a message."], optional: true },
    ],
  },
  {
    key: "announcements",
    title: ["الإعلانات", "Announcements"],
    steps: [
      { place: "announcements", target: "main h1", title: ["الإعلانات", "Announcements"], body: ["أخبار الشركة الرسمية. المثبّت في الأعلى، والجديد يصلك إشعاراً.", "The company's official news. Pinned ones on top; new ones reach you as a notification."] },
      { place: "announcements", target: "main", title: ["اقرأ وتفاعل", "Read and react"], body: ["اضغط إعلاناً لتقرأه كاملاً. الإدارة تنشر إعلاناً جديداً لكل الشركة أو لفريق.", "Press one to read it all. Management posts to the whole company or to one team."] },
    ],
  },
  {
    key: "performance",
    title: ["الأداء", "Performance"],
    steps: [
      { place: "performance", target: "main h1", title: ["الأداء", "Performance"], body: ["كيف يسير العمل: الأفراد نجوم، والفرق كواكب صغيرة.", "How the work goes: people are stars, teams are small planets."] },
      { place: "performance", target: "nav.gx-crumbs", title: ["أين أنت", "Where you are"], body: ["الأعضاء أو الفرق، وداخل الفريق اختر عضواً لترى أداءه.", "Members or teams; inside a team, pick a member to see their work."], optional: true },
      { place: "performance", target: "main", title: ["الأرقام", "The numbers"], body: ["المنجز في وقته، المتأخر، ومتوسط زمن الإنجاز لكل شخص وفريق.", "Done on time, late, and the average time to finish, for each person and team."] },
    ],
  },
  {
    key: "teams",
    title: ["الفرق", "Teams"],
    steps: [
      { place: "teams", target: "main h1", title: ["الفرق", "Teams"], body: ["فرق الشركة: قائد كل فريق وأعضاؤه.", "The company's teams: each team's leader and members."] },
      { place: "teams", target: "main", title: ["افتح فريقاً", "Open a team"], body: ["اضغط فريقاً لترى أعضاءه وتقييمه. الإدارة تنشئ فرقاً وتعدّلها، وتعلّم الفرق التجريبية.", "Press a team to see its members and rating. Management makes and edits teams, and marks trial ones."] },
    ],
  },
  {
    key: "ratings",
    title: ["التقييمات", "Ratings"],
    steps: [
      { place: "ratings", target: "main h1", title: ["التقييمات", "Ratings"], body: ["تقييم الأشخاص والفرق بالنجوم، مع الثناء والسجل.", "Rate people and teams with stars, with compliments and a log."] },
      { place: "ratings", target: "section[aria-labelledby=board-title]", title: ["المتصدّرون", "The leaderboard"], body: ["الأعلى تقييماً. صاحب 4.6 نجمة فأكثر يصبح عضواً مميّزاً.", "The best rated. 4.6 stars or more makes a special member."], optional: true },
      { place: "ratings", target: "section[aria-labelledby=rate-title]", title: ["قيّم الآن", "Rate now"], body: ["اختر شخصاً أو فريقاً وأعطه نجوماً وكلمة شكر.", "Pick a person or team, give stars and a word of thanks."], optional: true },
      { place: "ratings", target: "section[aria-labelledby=log-title]", title: ["السجل", "The log"], body: ["كل تقييم: من قيّم من ومتى.", "Every rating: who rated whom, and when."], optional: true },
    ],
  },
  {
    key: "reports",
    title: ["التقارير", "Reports"],
    steps: [
      { place: "reports", target: "main h1", title: ["التقارير", "Reports"], body: ["تقارير جاهزة للمشاريع والأشخاص والدورات.", "Ready reports on projects, people and sprints."] },
      { place: "reports", target: "#report-projects", title: ["اختر التقرير", "Pick a report"], body: ["المشاريع، الأشخاص أو الدورات، ثم المدة.", "Projects, people or sprints, then the period."], optional: true },
      { place: "reports", target: "#report-panel", title: ["التقرير", "The report"], body: ["اقرأه هنا أو نزّله ملفاً لتشاركه.", "Read it here, or download it as a file to share."], optional: true },
    ],
  },
  {
    key: "monitoring",
    title: ["المتابعة", "Monitoring"],
    steps: [
      { place: "monitoring", target: "main h1", title: ["المتابعة", "Monitoring"], body: ["ملاحظاتك وطلباتك إلى المدير التنفيذي، وردوده عليها.", "Your notes and requests to the CEO, and the CEO's answers."] },
      { place: "monitoring", target: "main", title: ["اكتب ملاحظة", "Write a note"], body: ["اكتب ملاحظة أو طلباً، أرفق ملفاً، واختر من يراه.", "Write a note or request, attach a file, and choose who sees it."] },
    ],
  },
  {
    key: "quick-actions",
    title: ["إجراءات سريعة", "Quick actions"],
    steps: [{ place: "quick-actions", target: "main h1", title: ["إجراءات سريعة", "Quick actions"], body: ["غيّر المطوّر والخطورة والأولوية والموعد لكثير من الأخطاء بسرعة، من قائمة واحدة.", "Change the developer, severity, priority and due day of many bugs quickly, from one list."] }],
  },
  {
    key: "inbox",
    title: ["ملاحظات المتابعة", "Monitoring notes"],
    steps: [
      { place: "inbox", target: "main h1", title: ["ملاحظات المتابعة", "Monitoring notes"], body: ["ما يرسله مسؤول المتابعة إليك: ملاحظات وطلبات.", "What the monitoring officer sends you: notes and requests."] },
      { place: "inbox", target: "main", title: ["ردّ وقرّر", "Answer and decide"], body: ["افتح ملاحظة لتردّ عليها، أو توافق على طلب أو ترفضه.", "Open a note to answer it, or approve or turn down a request."] },
    ],
  },
  {
    key: "requests",
    title: ["طلباتي", "My requests"],
    steps: [{ place: "requests", target: "main", title: ["طلباتي", "My requests"], body: ["طلباتك إلى الإدارة (إجازة، أداة، أي شيء) وحالة كل طلب.", "Your requests to management (leave, a tool, anything) and where each stands."] }],
  },
  {
    key: "notifications",
    title: ["الإشعارات", "Notifications"],
    steps: [
      { place: "notifications", target: "section[aria-labelledby=list-title]", title: ["كل الإشعارات", "Every notification"], body: ["اضغط إشعاراً لتذهب إلى ما يخصّه.", "Press one to go to what it's about."], optional: true },
      { place: "notifications", target: "section[aria-labelledby=device-title]", title: ["على هذا الجهاز", "On this device"], body: ["شغّل التنبيهات لتصلك والموقع مغلق.", "Turn alerts on so they reach you while the site is closed."], optional: true },
      { place: "notifications", target: "section[aria-labelledby=prefs-title]", title: ["ما يصلك", "What reaches you"], body: ["اختر أنواع الإشعارات التي تريدها.", "Choose which kinds of notifications you want."], optional: true },
    ],
  },
  {
    key: "bugs",
    title: ["الأخطاء البرمجية", "Bugs"],
    steps: [
      { place: "bugs", target: "main h1", title: ["الأخطاء البرمجية", "Bugs"], body: ["كل الأخطاء المسجّلة في المشاريع.", "Every bug reported in the projects."] },
      { place: "bugs", target: "section[aria-labelledby=by-project]", title: ["حسب المشروع", "By project"], body: ["عدد المفتوح في كل مشروع. اضغط مشروعاً لترى أخطاءه.", "How many are open in each project. Press one to see its bugs."], optional: true },
      { place: "bugs", target: "section[aria-labelledby=by-developer]", title: ["حسب المطوّر", "By developer"], body: ["من يعمل على ماذا، والمفتوح عند كل مطوّر.", "Who works on what, and what's open with each developer."], optional: true },
    ],
  },
  {
    key: "audit",
    title: ["سجل العمليات", "Audit log"],
    steps: [{ place: "audit", target: "main h1", title: ["سجل العمليات", "Audit log"], body: ["كل عملية مهمة في النظام: من فعلها ومتى. ابحث وصفِّ حسب الشخص أو النوع.", "Every important action in the system: who did it and when. Search and filter by person or kind."] }],
  },
  {
    key: "advanced",
    title: ["الإعدادات المتقدمة", "Advanced settings"],
    steps: [
      { place: "advanced", target: "main h1", title: ["الإعدادات المتقدمة", "Advanced settings"], body: ["مفاتيح الشركة كلها: الميزات، الوظائف، القواعد.", "The company's switches: features, jobs and rules."] },
      { place: "advanced", target: "section[aria-labelledby=adv-health]", title: ["صحة العمل", "Health"], body: ["الحسابات والعمل في نظرة.", "Accounts and work at a glance."], optional: true },
    ],
  },
  {
    key: "admin",
    title: ["إدارة النظام", "Administration"],
    steps: [{ place: "admin", target: "main h1", title: ["إدارة النظام", "Administration"], body: ["الحسابات، الجلسات، الاستيراد، وصحة النظام.", "Accounts, sessions, imports and the system's health."] }],
  },
  {
    key: "users",
    title: ["المستخدمون", "Users"],
    steps: [{ place: "users", target: "main h1", title: ["المستخدمون", "Users"], body: ["أضف حسابات الموظفين وعدّلها.", "Add and edit staff accounts."] }],
  },
];

/** Where the address is: one of the projects tour's places, or a menu key. */
export function placeOf(path: string, search: string): Place | null {
  const q = new URLSearchParams(search);
  if (path === "/") return q.get("track") ? "track" : q.get("project") ? "project" : "galaxy";
  if (/^\/projects\/\d+/.test(path)) return "board";
  if (/^\/tasks\/\d+/.test(path)) return "task";
  const key = path.split("/")[1];
  return PAGE_TOURS.some((t) => t.key === key) ? key : null;
}

/** The tour of a place, and the step it starts at (the projects tour starts where you are in it). */
export function tourFor(place: Place): { tour: Tour; start: number } | null {
  if (place === "task") return { tour: TASK_TOUR, start: 0 };
  if (["galaxy", "project", "track", "board"].includes(place)) {
    return { tour: PROJECTS_TOUR, start: Math.max(0, PROJECTS_TOUR.steps.findIndex((s) => s.place === place)) };
  }
  const tour = PAGE_TOURS.find((t) => t.key === place);
  return tour ? { tour, start: 0 } : null;
}

/** Every tour, for the tests. */
export const ALL_TOURS: Tour[] = [PROJECTS_TOUR, TASK_TOUR, ...PAGE_TOURS];
