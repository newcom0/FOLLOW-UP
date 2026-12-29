// What the demo's people wrote about themselves in their profiles (docs/backend.md section 32). All invented.
import type { AboutMe } from "@/features/profile";

export const ABOUT_PEOPLE: Record<number, AboutMe> = {
  1: {
    bio: "أدير الشركة منذ تأسيسها. أحب الاجتماعات القصيرة، والقرارات المكتوبة، وبابي مفتوح لكل فكرة.",
    city: "بغداد",
    skills: ["القيادة", "التخطيط", "التفاوض"],
  },
  2: {
    bio: "أقود المشاريع من الفكرة إلى التسليم. قبل أن تسألني متى ننتهي، اسألني ما الذي يوقفنا.",
    city: "كربلاء",
    skills: ["إدارة المشاريع", "Scrum", "تحليل المتطلبات", "إدارة المخاطر"],
    links: ["https://example.com/ahmed-kareem"],
    show_phone: true,
  },
  3: {
    bio: "أتابع سير العمل وأكتب التقارير. الأرقام عندي بداية الحديث لا نهايته.",
    city: "كربلاء",
    skills: ["المتابعة والتقييم", "التقارير", "Excel"],
  },
  4: {
    bio: "أكتب البرامج منذ عشر سنوات، وأقود فريق التطوير. أراجع الشيفرة كل صباح مع القهوة.",
    city: "الحلة",
    skills: ["Go", "PostgreSQL", "تصميم الأنظمة", "مراجعة الشيفرة"],
    links: ["https://example.com/mustafa"],
    show_phone: true,
  },
  5: {
    bio: "أبني الواجهات التي تراها كل يوم. أهتم بالتفاصيل الصغيرة: المسافات، والحركة، ووضوح الكلمات.",
    city: "كربلاء",
    skills: ["React", "Next.js", "TypeScript", "CSS", "Figma"],
    links: ["https://example.com/sara", "https://example.com/sara/designs"],
    show_phone: true,
  },
  6: {
    bio: "Backend developer. I like small services, clear logs and tests that tell a story.",
    city: "النجف",
    skills: ["Go", "Redis", "Docker"],
  },
  7: {
    bio: "أختبر كل شيء مرتين، وأكتب خطوات الخطأ كأن من يقرؤها يرى الشاشة أول مرة.",
    city: "بغداد",
    skills: ["اختبار يدوي", "Playwright", "كتابة التقارير"],
  },
  8: { bio: "إذا لم تستطع الدخول فأنا من تراسله.", city: "كربلاء", skills: ["الشبكات", "Linux", "أمن المعلومات"], show_phone: true },
  // Noor has not written anything yet: how an empty profile looks.
};

/** Invented numbers. */
export const PHONES: Record<number, string> = {
  1: "0770 000 0001",
  2: "0770 000 0002",
  4: "0770 000 0004",
  5: "0770 000 0005",
  6: "0770 000 0006",
  8: "0770 000 0008",
};
