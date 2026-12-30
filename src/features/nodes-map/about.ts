// What is behind a circle, in one sentence: its details say it with the mouse on it (Yasser, 27 December 2026: "when I
// stand on any node it shows me the details"). The circles made of data say their own facts; here are the ones that are
// always the same: the sections, the tools and the ones that add something. Plain (tests/unit/nodes-map-about.test.ts).
import type { Fmt } from "@/shared/lib/format";
import type { MapLevel, MapNode } from "@/shared/ui";

type Said = [ar: string, en: string];

/** By the section and the circle's key ("me": round the person at home), or by the key alone where it means the same everywhere. */
const ABOUT: Record<string, Said> = {
  me: ["كل أقسام المنصة تخرج من هنا.", "Every part of the platform opens from here."],
  "me/dashboard": ["ما يحتاج انتباهك الآن في كل المشاريع: المتأخر والمتوقف وما ينتظر قرارك.", "What needs you now in every project: late, stopped, or waiting for your decision."],
  "me/projects": ["المشاريع، وفي كل مشروع محاوره، وفي كل محور مهامه.", "The projects. Each one holds its tracks, and each track its tasks."],
  "me/my-tasks": ["المهام التي تعمل عليها، الأقرب موعداً أولاً.", "The tasks you are on, the nearest due day first."],
  "me/chat": ["محادثاتك مع الأشخاص، ومحادثات المشاريع، والخوادم، والقنوات.", "Your chats with people, the project chats, the servers and the channels."],
  "me/announcements": ["ما يُنشر لكل الشركة.", "What is posted for the whole company."],
  "me/performance": ["ما أُنجز وما كان في موعده، في المدة التي تختارها.", "What got done and what was on time, in the period you choose."],
  "me/teams": ["الفرق وقادتها وأعضاؤها، وما عليها من عمل.", "The teams, their leaders and people, and the work they have."],
  "me/ratings": ["تقييم الموظفين والفرق من خمس نجوم.", "Ratings of people and teams, out of five stars."],
  "me/reports": ["تقارير المشاريع والموظفين، للقراءة والطباعة.", "Reports on projects and people, to read and print."],
  "me/monitoring": ["ملاحظاتك وتقاريرك، وطلبات الموظفين.", "Your notes and reports, and the employees' requests."],
  "me/inbox": ["ما وصل إلى الإدارة من المتابعة: تقارير وملاحظات وطلبات.", "What monitoring sent to management: reports, notes and requests."],
  "me/requests": ["ما طلبته من الإدارة، وأين وصل كل طلب.", "What you asked management for, and where each request stands."],
  "me/notifications": ["كل ما وصلك من تنبيهات، الأحدث أولاً.", "Everything you were told about, the newest first."],
  "me/bugs": ["المشكلات المُبلَّغ عنها في كل المشاريع.", "The problems reported in every project."],
  "me/manage": ["الحسابات والفرق والأمان والصلاحيات وإعدادات المنصة.", "Accounts, teams, security, permissions and the platform's settings."],
  "me/overview": ["من متصل الآن، ومن يعمل على ماذا، وما فعله كل شخص، وما تغيّر في كل مشروع.", "Who is online, who works on what, what each person did, and what changed in every project."],

  "me/shortcuts": ["الأماكن التي تفتحها كل يوم، بضغطة واحدة.", "The places you open every day, one press away."],
  "shortcuts/edit": ["اختر ما يظهر هنا: مشروع أو مهمة أو محادثة أو صفحة، ورتّبها كما تريد.", "Choose what is here: a project, a task, a chat or a page, in the order you like."],

  "overview/online": ["من فتح المنصة الآن، وحالة كل شخص.", "Who has the platform open now, and everyone's status."],
  "overview/work": ["المشاريع المفتوحة، ومن اختار أن يعمل عليها اليوم.", "The open projects, and who chose to work on them today."],
  "overview/did": ["ما أنجزه كل شخص اليوم، من سجل المهام والمشاريع.", "What each person got done today, from the history of tasks and projects."],
  "overview/updates": ["آخر ما تغيّر في كل مشروع.", "The latest changes in every project."],
  "overview/offline": ["من أغلق المنصة، والأحدث خروجاً أولاً.", "Who closed the platform, the last to leave first."],
  "overview/none": ["لم يختاروا بعد المشاريع التي يعملون عليها اليوم.", "They have not chosen what they work on today."],

  "projects/new-project": ["ابدأ مشروعاً: اسمه ومديره وموعده.", "Start a project: its name, manager and dates."],
  "projects/new-track": ["المحور جزء من المشروع يجمع مهامه تحته.", "A track is one part of the project, with its tasks under it."],
  "projects/chat": ["المحادثة التي تجمع كل أعضاء المشروع.", "The chat with everyone in the project."],
  "projects/late": ["ما فات موعده ولم ينتهِ.", "Past its due day and not finished."],
  "projects/closed": ["المشكلات التي أُصلحت وأُغلقت.", "The problems that were fixed and closed."],
  "projects/by-person": ["المشكلات المفتوحة عند كل مطور.", "The open problems each developer has."],
  "projects/show-late": ["مهام فات موعدها ولم تنتهِ.", "Tasks past their due day and not finished."],
  "projects/show-blocked": ["مهام توقفت وتحتاج إلى حل.", "Tasks that stopped and need a solution."],
  "projects/show-review": ["مهام انتهت وتنتظر المراجعة.", "Tasks that are finished and wait for review."],
  "projects/edit-members": ["غيّر من يعمل في هذا المشروع.", "Change who works on this project."],
  "projects/set-phases": ["أجزاء المشروع حسب الزمن، بالترتيب.", "The parts of the project over time, in order."],
  "projects/set-github": ["اربط المشروع بمستودع الشيفرة.", "Connect the project to its code repository."],

  "new-task": ["أضف مهمة: ما المطلوب، ومن يعمل عليها، ومتى تُسلَّم.", "Add a task: what is needed, who does it and when it is due."],
  "new-step": ["خطوة صغيرة من هذه المهمة، تُؤشَّر عندما تنتهي.", "A small step of this task, ticked when it is done."],
  "new-bug": ["أخبر المطورين عن مشكلة: ما الذي حدث، وأين.", "Tell the developers about a problem: what happened, and where."],
  comments: ["ما كُتب عن هذه المهمة. اضغط لتقرأ وتكتب.", "What was written about this task. Press to read and write."],
  find: ["اكتب جزءاً من الاسم لتصل إليه مباشرة.", "Type a part of the name to go straight to it."],
  several: ["غيّر الحالة أو المسؤول لعدة مهام معاً.", "Change the state or the person of several tasks at once."],

  "my-tasks/approvals": ["مهام أنهاها أصحابها وتنتظر موافقتك لتُغلق.", "Tasks their people finished, waiting for your OK to close."],

  "dashboard/today-approvals": ["مهام أنهاها أصحابها وتنتظر موافقتك لتُغلق.", "Tasks their people finished, waiting for your OK to close."],
  "dashboard/today-bugs": ["مشكلات حرجة أو متأخرة لم تُصلح بعد.", "Critical or late problems that are not fixed yet."],
  "dashboard/today-due": ["مهام موعد تسليمها اليوم.", "Tasks that are due today."],
  "dashboard/today-soon": ["ما يحين موعده في الأيام القادمة.", "What is due in the coming days."],

  "chat/talk-people": ["اكتب لشخص واحد أو لمجموعة.", "Write to one person or to a group."],
  "chat/talk-teams": ["لكل فريق محادثة تجمع كل أعضائه.", "Every team has a chat with everyone in it."],
  "chat/talk-projects": ["لكل مشروع محادثة تجمع كل أعضائه.", "Every project has a chat with everyone in it."],
  "chat/talk-servers": ["الخادم مكان واحد فيه قنوات كثيرة، وكل قناة لموضوع.", "A server is one place with many channels, each for a topic."],
  "chat/talk-channels": ["قنوات البث: واحد ينشر، والباقون يقرؤون.", "Broadcast channels: one posts, the others read."],
  "chat/new-direct": ["اكتب إلى شخص واحد.", "Write to one person."],
  "chat/new-channel": ["أضف قناة إلى هذا الخادم.", "Add a channel to this server."],
  "chat/new-category": ["عنوان يجمع قنوات متشابهة.", "A heading for channels that go together."],
  "chat/categories": ["العناوين التي تجمع قنوات هذا الخادم.", "The headings this server's channels are under."],
  "chat/settings": ["الاسم والأدوار والقواعد ومن يدخل.", "The name, the roles, the rules and who may join."],
  "chat/about": ["أعضاء الخادم وأدواته.", "The server's people and tools."],
  "chat/join-server": ["خوادم مفتوحة يمكنك دخولها.", "Open servers you may join."],
  "chat/join-broadcast": ["قنوات بث يمكنك متابعتها.", "Broadcast channels you may follow."],

  "performance/teams": ["إنجاز كل فريق بدل كل شخص.", "How each team did, in place of each person."],
  "performance/period": ["غيّر المدة التي تُحسب فيها الأرقام.", "Change the period the numbers are counted in."],
  "performance/criteria": ["ما يُقيَّم عليه الموظف، وما وزن كل معيار.", "What a person is reviewed on, and how much each part counts."],
  "performance/my-team": ["عمل فريقك وأعضاؤه.", "Your team's work and people."],
  "performance/ratings": ["النجوم التي نالها عمله، وما كُتب معها.", "The stars this work got, and what was written with them."],
  "performance/reviews": ["التقييم المفصّل بالمعايير، مدة بعد مدة.", "The detailed review by criteria, period by period."],
  "performance/new-review": ["قيّم العمل في مدة محددة حسب المعايير.", "Review the work of a period, by the criteria."],
  rate: ["أعطِ تقييماً من خمس نجوم.", "Give a rating out of five stars."],
  "rate-team": ["أعطِ الفريق تقييماً من خمس نجوم.", "Give the team a rating out of five stars."],

  "teams/new-team": ["أنشئ فريقاً واختر قائده وأعضاءه.", "Make a team, and choose its leader and people."],
  "teams/chat": ["اكتب للفريق كله مرة واحدة.", "Write to the whole team at once."],
  "teams/ratings": ["التقييمات التي نالها الفريق.", "The ratings the team got."],
  "teams/celebrate": ["انشر تهنئة للفريق يراها الجميع.", "Post congratulations to the team, for everyone to see."],

  "ratings/teams": ["اختر فريقاً لتقييمه.", "Choose a team to rate."],
  "ratings/board": ["من نال أعلى التقييمات.", "Who has the highest ratings."],
  "ratings/log": ["كل تقييم أُعطي: لمن، وممن، ومتى.", "Every rating given: to whom, by whom and when."],

  "reports/bugs": ["المشكلات المفتوحة والمغلقة في كل المشاريع.", "The open and closed problems in every project."],

  "manage/accounts": ["كل الحسابات، حسب الوظيفة.", "Every account, by job."],
  "manage/structure": ["الفرق وقادتها وأعضاؤها، وما يحتاج إلى إصلاح فيها.", "The teams, their leaders and people, and what needs fixing."],
  "manage/security": ["محاولات الدخول، والأجهزة المتصلة، والحسابات المقفلة.", "Sign-in attempts, connected devices and locked accounts."],
  "manage/audit": ["من غيّر ماذا في المنصة، ومتى.", "Who changed what on the platform, and when."],
  "manage/permissions": ["ما يراه وما يغيّره كل دور وكل شخص.", "What each role and each person may see and change."],
  "manage/advanced": ["قواعد المنصة وأقسامها وأدوارها.", "The platform's rules, sections and roles."],
  "manage/health": ["النسخ الاحتياطي ومساحة التخزين.", "The backups and the storage."],
  "manage/import": ["أضف حسابات كثيرة مرة واحدة من ملف.", "Add many accounts at once from a file."],
  "manage/rules": ["متى يُقفل الحساب، ومتى يُرسل التذكير.", "When an account locks, and when reminders go out."],
  "manage/new-account": ["أضف شخصاً: اسمه وبريده ووظيفته.", "Add a person: name, email and job."],
  "manage/new-team": ["أنشئ فريقاً واختر قائده وأعضاءه.", "Make a team, and choose its leader and people."],
  "manage/new-role": ["دور جديد تختار ما يراه وما يغيّره.", "A new role: you choose what it sees and changes."],
  "manage/undo": ["أعد كل شيء كما كان قبل تغييراتك.", "Put everything back as it was before your changes."],
};

/** The levels with a sentence on every circle that has none of its own. */
export function withAbout(levels: MapLevel[], f: Pick<Fmt, "tr">): MapLevel[] {
  const section = levels[1]?.node.key;
  const say = (n: MapNode, depth: number): MapNode => {
    if (n.about) return n;
    const said = depth === 0 ? ABOUT.me : (ABOUT[`${depth === 1 ? "me" : section}/${n.key}`] ?? (depth > 1 ? ABOUT[n.key] : undefined));
    const second = n.second?.map((x) => ({ ...x, about: x.about ?? (ABOUT[`${n.key}/${x.key}`] && f.tr(...ABOUT[`${n.key}/${x.key}`])) }));
    return said || second ? { ...n, ...(said && { about: f.tr(...said) }), ...(second && { second }) } : n;
  };
  return levels.map((l, i) => ({ ...l, node: say(l.node, i), nodes: l.nodes.map((n) => say(n, i + 1)) }));
}
