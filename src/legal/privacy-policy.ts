import type { LanguageCode } from "../language";

export type PrivacyBlock =
  | { type: "p"; text: string }
  | { type: "ul"; items: string[] };

export type PrivacyArticle = {
  id: string;
  title: string;
  blocks: PrivacyBlock[];
};

export type PrivacyCopy = {
  title: string;
  effectiveDate: string;
  operatorCard: {
    heading: string;
    lines: string[];
  };
  intro: string;
  articles: PrivacyArticle[];
};

const OPERATOR_EMAILS = [
  "imagment.official@gmail.com",
  "imagment@gmail.com",
];

const en: PrivacyCopy = {
  title: "Privacy Policy",
  effectiveDate: "Effective date: 29 November 2026  ·  Version 1.0",
  operatorCard: {
    heading: "Controller",
    lines: [
      "Imagment Studios (hobby project; not a registered corporation)",
      "Service: GADTAC (https://gadtac-88819.web.app and related GADTAC domains)",
      `Contact: ${OPERATOR_EMAILS.join(" / ")}`,
      "No separate business establishment. Enquiries are handled by email.",
    ],
  },
  intro:
    "Imagment Studios (“we”) operates GADTAC, an online mathematics learning and community service. This Privacy Policy explains how we collect, use, store, share, and delete personal information, and what rights you have. We process only what is needed to run the service, and we do not sell personal information.",
  articles: [
    {
      id: "purpose",
      title: "1. Purpose of processing",
      blocks: [
        {
          type: "p",
          text: "We process personal information for the following purposes. We do not use it for other purposes without a lawful basis or your consent.",
        },
        {
          type: "ul",
          items: [
            "Account creation, authentication, session management, and account recovery",
            "Providing learning features: problems, submissions, ratings, streaks, notes, contests, and challenges",
            "Providing community features: profiles, friends, messages, Gammas, forums, chats, papers, and problem sets",
            "Displaying public contributions you choose to publish, including problems, comments, and papers",
            "Security, abuse prevention, customer support, and service operation",
            "Notices about the service and responses to statutory requests",
          ],
        },
      ],
    },
    {
      id: "items",
      title: "2. Personal information we process",
      blocks: [
        {
          type: "p",
          text: "We process the following information. Optional items are processed only if you provide them.",
        },
        {
          type: "ul",
          items: [
            "Account: email address, hashed authentication credentials or GitHub account identifiers, nickname, language preference, unique user ID",
            "Profile (optional): whether to show email, school names, workplaces",
            "Service use: problems created or solved, answers and submissions, ratings, badges, streaks, inventory, coins, hearts, editor settings",
            "Community: posts, comments, votes, papers and preprints, problem sets, Gamma membership and roles, friend and block lists, notifications, messages",
            "Technical: access time, browser and device information, security and connection logs processed by our processors while operating the service",
          ],
        },
        {
          type: "p",
          text: "You do not have to provide optional profile fields. If required account information is not provided, we cannot create or maintain an account.",
        },
      ],
    },
    {
      id: "retention",
      title: "3. Retention period",
      blocks: [
        {
          type: "p",
          text: "We keep personal information while your account is active. After you withdraw, we delete personal information from systems we control within one hour of the request, except as stated below.",
        },
        {
          type: "ul",
          items: [
            "Account, profile, private notes, local problems, messages, friend lists, notifications, and similar personal records: deleted within 1 hour of withdrawal",
            "Public learning and community content that other users still need (for example a problem statement you published): kept as service content, with your name replaced as described in Article 4",
            "Information we must keep under law: retained only for the statutory period",
            "Security logs and backups held by processors: retained according to that processor’s policy, then overwritten or destroyed",
          ],
        },
      ],
    },
    {
      id: "erasure",
      title: "4. Withdrawal and erasure",
      blocks: [
        {
          type: "p",
          text: "You may withdraw from GADTAC on your profile. After we confirm it is your request, we complete erasure of personal information in systems we control within one hour.",
        },
        {
          type: "ul",
          items: [
            "Your login, email, nickname, schools, workplaces, private notes, local problems, inventory, and similar personal records are deleted.",
            "Where your name still appears on public objects that remain for other users (solvers, problem authors, comments, papers, Gamma posts, and similar), the displayed name is replaced with “Nameless Scholar” (shown in translation when the site language is not English).",
            "A withdrawn profile is no longer reachable. Withdrawal cannot be undone, and the same email may be used to create a new account later as a new user.",
            "You may also email the controller and ask us to erase your information. We verify the requester and then apply the same process.",
          ],
        },
        {
          type: "p",
          text: "Erasure means we destroy the information so it cannot be restored in systems we control, or we irreversibly anonymise it so it can no longer identify you.",
        },
      ],
    },
    {
      id: "sharing",
      title: "5. Provision to third parties",
      blocks: [
        {
          type: "p",
          text: "We do not sell personal information. We do not provide it to third parties except where needed to provide the service you requested, where you have consented, or where the law requires or permits it (including an urgent request from a public authority to protect life or safety).",
        },
        {
          type: "p",
          text: "Content you publish is visible to other GADTAC users according to the feature you used. That is display of your contribution, not a sale of personal information.",
        },
      ],
    },
    {
      id: "processors",
      title: "6. Processors and transfers abroad",
      blocks: [
        {
          type: "p",
          text: "We use processors to operate GADTAC. Processing may take place outside the Republic of Korea.",
        },
        {
          type: "ul",
          items: [
            "Google LLC / Google Cloud / Firebase: authentication, Cloud Firestore database, hosting, and related security logs. The Firestore database for this project is in Tokyo (asia-northeast1). Other Firebase services follow Google’s settings and policies.",
            "GitHub, Inc.: GitHub sign-in, if you choose that method. GitHub processes identifiers according to GitHub’s terms and privacy statement.",
          ],
        },
        {
          type: "p",
          text: "These organisations process information to provide the contracted service. You may refuse GitHub sign-in by using an email account instead. If you refuse all processing needed to run the service, you cannot use GADTAC.",
        },
      ],
    },
    {
      id: "rights",
      title: "7. Your rights",
      blocks: [
        {
          type: "p",
          text: "You may access, correct, delete, or suspend processing of your personal information, and you may withdraw consent where processing is based on consent. You may exercise these rights on the service (profile, email visibility, withdrawal) or by emailing the controller.",
        },
        {
          type: "ul",
          items: [
            "We verify that the requester is the data subject or a lawful representative, then act without delay.",
            "You may correct nickname, email visibility, schools, and workplaces on your profile.",
            "You may withdraw as described in Article 4.",
            "A legal representative of a child may exercise these rights on the child’s behalf where the law allows.",
          ],
        },
      ],
    },
    {
      id: "security",
      title: "8. Security measures",
      blocks: [
        {
          type: "p",
          text: "We take technical and organisational measures appropriate to the nature of this service, including:",
        },
        {
          type: "ul",
          items: [
            "Access control: only signed-in users, and only with the permissions needed for each feature",
            "Transmission protection: HTTPS for the website",
            "Authentication: Firebase Authentication; passwords are not stored in Firestore in plain text",
            "Database rules that restrict who can read and write each collection",
            "Minimisation: we ask only for information needed to run the service",
          ],
        },
      ],
    },
    {
      id: "cookies",
      title: "9. Cookies and local storage",
      blocks: [
        {
          type: "p",
          text: "GADTAC does not use advertising or analytics cookies. The site stores the language you choose in the browser’s local storage. Firebase Authentication may use browser storage to keep you signed in. You can delete this data in your browser; if you do, you may need to sign in or choose a language again.",
        },
      ],
    },
    {
      id: "children",
      title: "10. Children under 14",
      blocks: [
        {
          type: "p",
          text: "GADTAC is not intended for children under 14. Until a verifiable parental-consent process is in place, a person under 14 must not create an account. During sign-up we ask you to confirm that you are at least 14. If we learn that a child under 14 has registered, we will delete that account and related personal information.",
        },
      ],
    },
    {
      id: "officer",
      title: "11. Privacy contact",
      blocks: [
        {
          type: "p",
          text: "For access, correction, deletion, complaints, or any privacy enquiry, contact:",
        },
        {
          type: "ul",
          items: [
            "Imagment Studios — GADTAC privacy contact",
            `Email: ${OPERATOR_EMAILS.join(" / ")}`,
          ],
        },
        {
          type: "p",
          text: "We will confirm receipt and respond after verifying the requester.",
        },
      ],
    },
    {
      id: "remedy",
      title: "12. Remedy for infringement",
      blocks: [
        {
          type: "p",
          text: "If you believe your personal information has been infringed, you may seek help from the following institutions, in addition to contacting us.",
        },
        {
          type: "ul",
          items: [
            "Personal Information Dispute Mediation Committee: 1833-6972, www.kopico.go.kr",
            "Personal Information Infringement Report Center (KISA): 118, privacy.kisa.or.kr",
            "Supreme Prosecutors’ Office Cyber Investigation Division: 1301, www.spo.go.kr",
            "Korean National Police Agency Cyber Bureau: 182, ecrm.cyber.go.kr",
          ],
        },
      ],
    },
    {
      id: "changes",
      title: "13. Changes to this policy",
      blocks: [
        {
          type: "p",
          text: "If we change this policy, we will publish the new version on this page with the effective date. Material changes will be announced on the service in advance where reasonably possible. The current policy is always the version posted here.",
        },
      ],
    },
  ],
};

const ko: PrivacyCopy = {
  title: "개인정보 처리방침",
  effectiveDate: "시행일: 2026년 11월 29일  ·  버전 1.0",
  operatorCard: {
    heading: "개인정보처리자",
    lines: [
      "Imagment Studios (사업자 등록된 법인·단체가 아닌 취미 프로젝트)",
      "서비스명: GADTAC (https://gadtac-88819.web.app 및 관련 GADTAC 도메인)",
      `문의: ${OPERATOR_EMAILS.join(" / ")}`,
      "별도 사업장은 두지 않으며, 이메일을 통해 접수·회신합니다.",
    ],
  },
  intro:
    "Imagment Studios(이하 “운영자”)는 수학 학습·커뮤니티 서비스 GADTAC(이하 “서비스”)를 운영하면서 「개인정보 보호법」 등 관련 법령에 따라 이용자의 개인정보를 적법하고 안전하게 처리하기 위하여 이 개인정보 처리방침을 둡니다. 운영자는 서비스를 제공하는 데 필요한 범위에서만 개인정보를 처리하며, 개인정보를 판매하지 않습니다.",
  articles: [
    {
      id: "purpose",
      title: "제1조 개인정보의 처리 목적",
      blocks: [
        {
          type: "p",
          text: "운영자는 다음 목적을 위하여 개인정보를 처리합니다. 처리 목적이 변경되는 경우에는 관련 법령에 따라 별도의 동의를 받는 등 필요한 조치를 이행합니다.",
        },
        {
          type: "ul",
          items: [
            "회원 가입, 본인 인증, 로그인 상태 유지, 계정 관리",
            "학습 기능 제공: 문제 열람·제출·채점, 난이도·레이팅·배지, 연속 풀이, 노트, 대회·챌린지",
            "커뮤니티 기능 제공: 프로필, 친구, 메시지, Gamma, 포럼·채팅, 논문·프리프린트, 문제집",
            "이용자가 공개한 기여(문제, 댓글, 논문 등)의 표시 및 서비스 운영",
            "부정 이용 방지, 보안, 고객 문의 대응, 서비스 개선",
            "법령에 따른 의무 이행 및 서비스 관련 안내",
          ],
        },
      ],
    },
    {
      id: "items",
      title: "제2조 처리하는 개인정보의 항목",
      blocks: [
        {
          type: "p",
          text: "운영자는 다음 개인정보를 처리합니다. 선택 항목은 이용자가 입력한 경우에만 처리합니다.",
        },
        {
          type: "ul",
          items: [
            "계정: 이메일 주소, 비밀번호 등 인증 정보(또는 GitHub 계정 식별 정보), 닉네임, 언어 설정, 이용자 고유 식별자",
            "프로필(선택): 이메일 공개 여부, 학교명, 직장명",
            "서비스 이용: 생성·풀이한 문제, 답안·제출 기록, 레이팅, 배지, 연속 풀이, 인벤토리, 코인, 하트, 편집기 설정",
            "커뮤니티: 게시물·댓글·투표, 논문·프리프린트, 문제집, Gamma 멤버십·역할, 친구·차단 목록, 알림, 메시지",
            "자동 생성 정보: 접속 시각, 브라우저·기기 정보, 보안·접속 기록(처리위탁 사업자가 서비스 운영 과정에서 처리할 수 있음)",
          ],
        },
        {
          type: "p",
          text: "필수 항목을 제공하지 않으면 회원 가입 또는 서비스 이용이 제한될 수 있습니다. 선택 항목을 제공하지 않아도 기본 서비스는 이용할 수 있습니다.",
        },
      ],
    },
    {
      id: "retention",
      title: "제3조 개인정보의 처리 및 보유 기간",
      blocks: [
        {
          type: "p",
          text: "운영자는 법령에 따른 보유 기간 또는 이용자로부터 개인정보를 수집 시에 동의받은 보유 기간 내에서 개인정보를 처리·보유합니다. 원칙적으로 회원 탈퇴 시까지 보유하며, 탈퇴 요청이 확인된 때부터 1시간 이내에 운영자가 관리하는 시스템에서 개인정보를 파기합니다. 다만 다음의 경우에는 해당 기간 동안 보유합니다.",
        },
        {
          type: "ul",
          items: [
            "계정·프로필, 개인 노트, 로컬 문제, 메시지, 친구 목록, 알림 등 개인 기록: 탈퇴 후 1시간 이내 파기",
            "다른 이용자의 학습·커뮤니티 이용에 필요한 공개 콘텐츠(예: 공개된 문제 본문): 서비스 콘텐츠로 보존하되, 제4조에 따라 식별 정보를 대체",
            "법령에 따라 보존할 의무가 있는 정보: 해당 법령에서 정한 기간",
            "처리위탁 사업자의 보안 로그·백업: 해당 사업자의 보존 정책에 따른 기간 후 파기 또는 덮어쓰기",
          ],
        },
      ],
    },
    {
      id: "erasure",
      title: "제4조 회원 탈퇴 및 개인정보의 파기",
      blocks: [
        {
          type: "p",
          text: "이용자는 프로필의 탈퇴 기능을 통하여 언제든지 서비스 이용을 해지할 수 있습니다. 운영자는 본인 확인 후, 탈퇴 요청 시점부터 1시간 이내에 운영자가 관리하는 활성 시스템에서 해당 이용자의 개인정보를 파기합니다.",
        },
        {
          type: "ul",
          items: [
            "로그인 정보, 이메일, 닉네임, 학교·직장, 개인 노트, 로컬 문제, 인벤토리 등 개인 기록은 삭제합니다.",
            "다른 이용자에게 계속 제공되어야 하는 공개 객체(문제 작성자, 해결한 사람 목록, 댓글·논문·Gamma 게시물 등)에 남아 있는 이름은 “Nameless Scholar”(사이트 언어가 한국어인 경우 “이름 없는 학자”)로 대체합니다.",
            "탈퇴한 이용자의 프로필은 더 이상 열람할 수 없습니다. 탈퇴는 취소할 수 없으며, 같은 이메일로 다시 가입하는 경우 새로운 이용자로 처리됩니다.",
            "프로필 탈퇴가 어려운 경우 운영자 이메일로 삭제 요청을 할 수 있습니다. 본인 확인 후 동일한 절차를 적용합니다.",
          ],
        },
        {
          type: "p",
          text: "파기 방법은 복구가 불가능한 방법으로 영구 삭제하거나, 더 이상 특정 개인을 알아볼 수 없도록 비가역적으로 익명 처리하는 방식입니다.",
        },
      ],
    },
    {
      id: "sharing",
      title: "제5조 개인정보의 제3자 제공",
      blocks: [
        {
          type: "p",
          text: "운영자는 개인정보를 제3자에게 제공하지 않습니다. 다만 이용자가 동의한 경우, 이용자가 요청한 서비스를 이행하기 위하여 필요한 경우, 또는 법령에 근거가 있거나 수사기관의 적법한 요청이 있는 경우 등 「개인정보 보호법」에서 허용하는 때에는 예외로 합니다.",
        },
        {
          type: "p",
          text: "이용자가 서비스에서 공개한 게시물·문제·논문 등은 해당 기능의 이용 범위 안에서 다른 이용자에게 표시됩니다. 이는 이용자가 선택한 공개에 따른 것으로, 개인정보의 판매에 해당하지 않습니다.",
        },
      ],
    },
    {
      id: "processors",
      title: "제6조 개인정보 처리의 위탁 및 국외 이전",
      blocks: [
        {
          type: "p",
          text: "운영자는 서비스 제공을 위하여 다음과 같이 개인정보 처리를 위탁하며, 이 과정에서 개인정보가 국외로 이전될 수 있습니다.",
        },
        {
          type: "ul",
          items: [
            "수탁자: Google LLC / Google Cloud / Firebase. 위탁 업무: 계정 인증, Cloud Firestore 데이터베이스, 웹 호스팅 및 관련 보안 로그. 이전 국가: 일본 등 Google이 서비스를 제공하는 지역. 이 프로젝트의 Firestore 위치는 도쿄(asia-northeast1)입니다. 이전 시기 및 방법: 회원 가입·서비스 이용 시 정보통신망을 통해 전송됩니다.",
            "수탁자: GitHub, Inc. 위탁 업무: GitHub 계정을 이용한 로그인(이용자가 해당 방식을 선택한 경우). 이전 국가: GitHub의 정책 및 설정에 따릅니다.",
          ],
        },
        {
          type: "p",
          text: "운영자는 위탁 계약 또는 해당 사업자의 약관·처리방침에 따라 개인정보가 안전하게 관리되도록 합니다. GitHub 로그인을 원하지 않으면 이메일 계정으로 가입할 수 있습니다. 서비스 운영에 필요한 처리 자체를 거부하면 GADTAC을 이용할 수 없습니다.",
        },
      ],
    },
    {
      id: "rights",
      title: "제7조 정보주체와 법정대리인의 권리·의무 및 행사 방법",
      blocks: [
        {
          type: "p",
          text: "이용자는 언제든지 자신의 개인정보에 대하여 열람, 정정·삭제, 처리정지, 동의 철회를 요구할 수 있습니다. 권리 행사는 서비스 내 기능(프로필 수정, 이메일 공개 설정, 회원 탈퇴) 또는 운영자 이메일을 통하여 할 수 있습니다.",
        },
        {
          type: "ul",
          items: [
            "운영자는 청구인이 본인 또는 정당한 대리인인지 확인한 뒤 지체 없이 조치합니다.",
            "닉네임, 이메일 공개 여부, 학교·직장 정보는 프로필에서 직접 정정할 수 있습니다.",
            "회원 탈퇴는 제4조에 따릅니다.",
            "만 14세 미만 아동의 법정대리인은 법령이 허용하는 범위에서 아동을 대신하여 권리를 행사할 수 있습니다.",
          ],
        },
        {
          type: "p",
          text: "이용자는 자신의 개인정보를 최신으로 유지할 책임이 있으며, 타인의 정보를 도용해서는 안 됩니다.",
        },
      ],
    },
    {
      id: "security",
      title: "제8조 개인정보의 안전성 확보조치",
      blocks: [
        {
          type: "p",
          text: "운영자는 개인정보의 안전성 확보를 위하여 다음과 같은 조치를 하고 있습니다.",
        },
        {
          type: "ul",
          items: [
            "관리적 조치: 권한 있는 이용자만 해당 기능에 접근하도록 계정 권한을 구분",
            "기술적 조치: 웹사이트 전송 구간의 HTTPS 암호화, Firebase Authentication을 통한 인증, Firestore 보안 규칙에 따른 읽기·쓰기 제한",
            "물리적 조치: 별도 사업장을 두지 않으며, 데이터는 수탁자의 클라우드 인프라에서 관리",
            "개인정보 최소화: 서비스 제공에 필요한 항목만 수집",
          ],
        },
      ],
    },
    {
      id: "cookies",
      title: "제9조 개인정보 자동 수집 장치의 설치·운영 및 거부",
      blocks: [
        {
          type: "p",
          text: "GADTAC은 광고·행태 분석 목적의 쿠키를 사용하지 않습니다. 이용자가 선택한 언어는 브라우저의 로컬 저장소에 보관되며, Firebase Authentication은 로그인 상태 유지를 위하여 브라우저 저장소를 사용할 수 있습니다. 브라우저 설정에서 저장 데이터를 삭제할 수 있으며, 이 경우 다시 로그인하거나 언어를 선택해야 할 수 있습니다.",
        },
      ],
    },
    {
      id: "children",
      title: "제10조 만 14세 미만 아동의 개인정보 보호",
      blocks: [
        {
          type: "p",
          text: "GADTAC은 만 14세 미만 아동을 대상으로 하지 않습니다. 법정대리인 동의 확인 절차가 마련되기 전까지 만 14세 미만은 회원 가입을 할 수 없습니다. 가입 과정에서 만 14세 이상임을 확인하며, 만 14세 미만임이 확인되면 해당 계정과 관련 개인정보를 지체 없이 삭제합니다.",
        },
      ],
    },
    {
      id: "officer",
      title: "제11조 개인정보 보호책임자",
      blocks: [
        {
          type: "p",
          text: "개인정보 처리에 관한 업무를 총괄하고, 불만 처리 및 피해 구제를 위하여 아래와 같이 개인정보 보호책임자를 지정합니다.",
        },
        {
          type: "ul",
          items: [
            "개인정보 보호책임자: Imagment Studios (GADTAC 운영 담당)",
            `이메일: ${OPERATOR_EMAILS.join(" / ")}`,
          ],
        },
        {
          type: "p",
          text: "개인정보 열람청구 등 요청은 위 이메일로 접수하며, 본인 확인 후 회신합니다.",
        },
      ],
    },
    {
      id: "remedy",
      title: "제12조 권익침해 구제 방법",
      blocks: [
        {
          type: "p",
          text: "개인정보 침해에 대한 신고나 상담이 필요하면 운영자에 문의하는 것 외에 다음 기관에 문의할 수 있습니다.",
        },
        {
          type: "ul",
          items: [
            "개인정보분쟁조정위원회: 1833-6972, www.kopico.go.kr",
            "개인정보침해신고센터(한국인터넷진흥원): 118, privacy.kisa.or.kr",
            "대검찰청 사이버수사과: 1301, www.spo.go.kr",
            "경찰청 사이버수사국: 182, ecrm.cyber.go.kr",
          ],
        },
      ],
    },
    {
      id: "changes",
      title: "제13조 처리방침의 변경",
      blocks: [
        {
          type: "p",
          text: "이 개인정보 처리방침은 시행일부터 적용됩니다. 내용이 추가·삭제·수정되면 변경 사항과 시행 시기를 이 페이지에 공개합니다. 중요한 변경이 있으면 시행 전에 서비스에 공지할 수 있습니다. 이용자가 확인해야 할 최신 방침은 항상 이 페이지에 게시된 버전입니다.",
        },
      ],
    },
  ],
};

const zhCN: PrivacyCopy = {
  title: "隐私政策",
  effectiveDate: "生效日期：2026年11月29日  ·  版本 1.0",
  operatorCard: {
    heading: "个人信息处理者",
    lines: [
      "Imagment Studios（爱好项目，非登记法人）",
      "服务：GADTAC（https://gadtac-88819.web.app 及相关 GADTAC 域名）",
      `联系：${OPERATOR_EMAILS.join(" / ")}`,
      "无独立营业场所，咨询通过电子邮件受理。",
    ],
  },
  intro:
    "Imagment Studios（以下简称“我们”）运营数学学习与社区服务 GADTAC。本政策说明我们如何收集、使用、保存、共享和删除个人信息，以及您享有的权利。我们仅在运营服务所需范围内处理个人信息，并且不出售个人信息。",
  articles: [
    {
      id: "purpose",
      title: "1. 处理目的",
      blocks: [
        {
          type: "p",
          text: "我们出于以下目的处理个人信息，未经合法依据或您的同意，不会用于其他目的。",
        },
        {
          type: "ul",
          items: [
            "注册、身份验证、登录状态维护与账户管理",
            "提供学习功能：题目、提交、评分、连续解题、笔记、竞赛与挑战",
            "提供社区功能：资料、好友、消息、Gamma、论坛与聊天、论文与题集",
            "展示您选择公开发布的内容",
            "安全、防滥用、客户支持与服务运营",
            "履行法定义务及服务相关通知",
          ],
        },
      ],
    },
    {
      id: "items",
      title: "2. 处理的个人信息",
      blocks: [
        {
          type: "p",
          text: "我们处理以下信息。可选项目仅在您填写时处理。",
        },
        {
          type: "ul",
          items: [
            "账户：电子邮箱、认证凭据或 GitHub 标识、昵称、语言、用户唯一标识",
            "资料（可选）：是否公开邮箱、学校、工作单位",
            "使用记录：创建或解答的题目、提交、评分、徽章、连续记录、背包、硬币、红心、编辑器设置",
            "社区：帖子、评论、投票、论文、题集、Gamma 身份、好友与屏蔽名单、通知、消息",
            "技术信息：访问时间、浏览器与设备信息、处理者在运营中可能处理的安全与连接日志",
          ],
        },
      ],
    },
    {
      id: "retention",
      title: "3. 保存期限",
      blocks: [
        {
          type: "p",
          text: "账户存续期间保存个人信息。注销后，我们在提出请求起 1 小时内删除我们控制的系统中的个人信息，下列情形除外。",
        },
        {
          type: "ul",
          items: [
            "账户、资料、私人笔记、本地题目、消息、好友名单、通知等：注销后 1 小时内删除",
            "其他用户仍需使用的公开内容（例如已发布的题目正文）：作为服务内容保留，并按第 4 条替换姓名",
            "依法必须保存的信息：仅在法定期限内保存",
            "处理者持有的安全日志与备份：按其政策保存后销毁或覆盖",
          ],
        },
      ],
    },
    {
      id: "erasure",
      title: "4. 注销与删除",
      blocks: [
        {
          type: "p",
          text: "您可在个人资料页申请注销。我们确认系本人申请后，在 1 小时内完成我们控制的系统中的个人信息删除。",
        },
        {
          type: "ul",
          items: [
            "登录信息、邮箱、昵称、学校与工作单位、私人笔记、本地题目、背包等个人记录将被删除。",
            "仍需向其他用户展示的公开对象（作者、解题者、评论、论文、Gamma 帖子等）上的姓名将替换为 “Nameless Scholar”（简体中文界面显示为“无名学者”）。",
            "已注销的资料页无法再访问。注销不可撤销；使用同一邮箱再次注册将视为新用户。",
            "也可向处理者发送电子邮件申请删除，核实身份后适用同一流程。",
          ],
        },
      ],
    },
    {
      id: "sharing",
      title: "5. 向第三方提供",
      blocks: [
        {
          type: "p",
          text: "我们不出售个人信息，除提供您所请求的服务、获得同意或法律要求或允许外，不向第三方提供个人信息。",
        },
        {
          type: "p",
          text: "您在服务中公开的内容会按相应功能向其他用户展示，这不属于出售个人信息。",
        },
      ],
    },
    {
      id: "processors",
      title: "6. 委托处理与境外转移",
      blocks: [
        {
          type: "p",
          text: "为运营 GADTAC，我们使用处理者，处理可能发生在大韩民国境外。",
        },
        {
          type: "ul",
          items: [
            "Google LLC / Google Cloud / Firebase：认证、Cloud Firestore、托管及相关安全日志。本项目 Firestore 位于东京（asia-northeast1）。",
            "GitHub, Inc.：若您选择 GitHub 登录。GitHub 按其条款与隐私声明处理标识信息。",
          ],
        },
      ],
    },
    {
      id: "rights",
      title: "7. 您的权利",
      blocks: [
        {
          type: "p",
          text: "您可以查阅、更正、删除或停止处理个人信息，并在处理基于同意时撤回同意。可通过服务内功能或向处理者发送电子邮件行使权利。我们将在核实请求人后尽快处理。",
        },
      ],
    },
    {
      id: "security",
      title: "8. 安全措施",
      blocks: [
        {
          type: "ul",
          items: [
            "访问控制与功能权限区分",
            "网站传输使用 HTTPS",
            "Firebase Authentication；密码不以明文保存在 Firestore",
            "数据库安全规则限制读写",
            "仅收集运营服务所需的信息",
          ],
        },
      ],
    },
    {
      id: "cookies",
      title: "9. Cookie 与本地存储",
      blocks: [
        {
          type: "p",
          text: "GADTAC 不使用广告或分析 Cookie。您选择的语言保存在浏览器本地存储中。Firebase Authentication 可能使用浏览器存储以维持登录。您可在浏览器中删除这些数据。",
        },
      ],
    },
    {
      id: "children",
      title: "10. 未满 14 周岁",
      blocks: [
        {
          type: "p",
          text: "GADTAC 不面向未满 14 周岁的儿童。在建立可验证的监护人同意程序之前，未满 14 周岁者不得注册。注册时须确认已满 14 周岁。若发现未满 14 周岁者注册，我们将删除该账户及相关个人信息。",
        },
      ],
    },
    {
      id: "officer",
      title: "11. 隐私联系人",
      blocks: [
        {
          type: "ul",
          items: [
            "Imagment Studios — GADTAC 隐私联系人",
            `电子邮箱：${OPERATOR_EMAILS.join(" / ")}`,
          ],
        },
      ],
    },
    {
      id: "remedy",
      title: "12. 侵权救济",
      blocks: [
        {
          type: "p",
          text: "若认为个人信息受到侵害，除联系我们外，还可向下列机构求助。",
        },
        {
          type: "ul",
          items: [
            "个人信息纠纷调解委员会：1833-6972，www.kopico.go.kr",
            "个人信息侵害申报中心（KISA）：118，privacy.kisa.or.kr",
            "大检察厅网络搜查课：1301，www.spo.go.kr",
            "警察厅网络搜查局：182，ecrm.cyber.go.kr",
          ],
        },
      ],
    },
    {
      id: "changes",
      title: "13. 政策变更",
      blocks: [
        {
          type: "p",
          text: "本政策自生效日起施行。如有修改，将在本页公布新版本及施行日期。重大变更将尽可能提前在服务内公告。现行政策以本页公布的版本为准。",
        },
      ],
    },
  ],
};

const zhTW: PrivacyCopy = {
  title: "隱私權政策",
  effectiveDate: "施行日期：2026年11月29日  ·  版本 1.0",
  operatorCard: {
    heading: "個人資料處理者",
    lines: [
      "Imagment Studios（興趣專案，非登記法人）",
      "服務：GADTAC（https://gadtac-88819.web.app 及相關 GADTAC 網域）",
      `聯絡：${OPERATOR_EMAILS.join(" / ")}`,
      "無獨立營業場所，詢問以電子郵件受理。",
    ],
  },
  intro:
    "Imagment Studios（以下稱「我們」）營運數學學習與社群服務 GADTAC。本政策說明我們如何蒐集、使用、保存、共享與刪除個人資料，以及您享有的權利。我們僅在營運服務所需範圍內處理個人資料，且不出售個人資料。",
  articles: [
    {
      id: "purpose",
      title: "1. 處理目的",
      blocks: [
        {
          type: "p",
          text: "我們基於下列目的處理個人資料，未經合法依據或您的同意，不會用於其他目的。",
        },
        {
          type: "ul",
          items: [
            "註冊、身分驗證、維持登入狀態與帳號管理",
            "提供學習功能：題目、提交、評分、連續解題、筆記、競賽與挑戰",
            "提供社群功能：個人檔案、好友、訊息、Gamma、論壇與聊天、論文與題本",
            "展示您選擇公開發表的內容",
            "安全、防濫用、客戶支援與服務營運",
            "履行法定義務及服務相關通知",
          ],
        },
      ],
    },
    {
      id: "items",
      title: "2. 處理的個人資料",
      blocks: [
        {
          type: "p",
          text: "我們處理下列資料。選填項目僅在您提供時處理。",
        },
        {
          type: "ul",
          items: [
            "帳號：電子郵件、驗證憑證或 GitHub 識別資訊、暱稱、語言、使用者唯一識別碼",
            "個人檔案（選填）：是否公開電子郵件、學校、工作單位",
            "使用紀錄：建立或解答的題目、提交、評分、徽章、連續紀錄、背包、硬幣、愛心、編輯器設定",
            "社群：貼文、留言、投票、論文、題本、Gamma 身分、好友與封鎖名單、通知、訊息",
            "技術資訊：存取時間、瀏覽器與裝置資訊、處理者於營運過程可能處理的安全與連線紀錄",
          ],
        },
      ],
    },
    {
      id: "retention",
      title: "3. 保存期間",
      blocks: [
        {
          type: "p",
          text: "帳號存續期間保存個人資料。註銷後，我們於提出請求起 1 小時內刪除我們所管理系統中的個人資料，下列情形除外。",
        },
        {
          type: "ul",
          items: [
            "帳號、個人檔案、私人筆記、本機題目、訊息、好友名單、通知等：註銷後 1 小時內刪除",
            "其他使用者仍需使用的公開內容（例如已發布的題目本文）：作為服務內容保留，並依第 4 條替換姓名",
            "依法必須保存的資料：僅於法定期限內保存",
            "處理者持有的安全紀錄與備份：依其政策保存後銷毀或覆寫",
          ],
        },
      ],
    },
    {
      id: "erasure",
      title: "4. 註銷與刪除",
      blocks: [
        {
          type: "p",
          text: "您可在個人檔案頁申請註銷。我們確認為本人申請後，於 1 小時內完成我們所管理系統中的個人資料刪除。",
        },
        {
          type: "ul",
          items: [
            "登入資訊、電子郵件、暱稱、學校與工作單位、私人筆記、本機題目、背包等個人紀錄將被刪除。",
            "仍需向其他使用者展示的公開物件（作者、解題者、留言、論文、Gamma 貼文等）上的姓名，將替換為 “Nameless Scholar”（繁體中文介面顯示為「無名學者」）。",
            "已註銷的個人檔案無法再瀏覽。註銷無法撤回；以同一電子郵件再次註冊將視為新使用者。",
            "亦可寄信給處理者申請刪除，身分確認後適用同一程序。",
          ],
        },
      ],
    },
    {
      id: "sharing",
      title: "5. 提供予第三人",
      blocks: [
        {
          type: "p",
          text: "我們不出售個人資料。除提供您所請求的服務、獲得同意，或法令要求或允許外，不向第三人提供個人資料。",
        },
      ],
    },
    {
      id: "processors",
      title: "6. 委託處理與境外移轉",
      blocks: [
        {
          type: "ul",
          items: [
            "Google LLC / Google Cloud / Firebase：驗證、Cloud Firestore、託管及相關安全紀錄。本專案 Firestore 位於東京（asia-northeast1）。",
            "GitHub, Inc.：若您選擇 GitHub 登入。",
          ],
        },
      ],
    },
    {
      id: "rights",
      title: "7. 您的權利",
      blocks: [
        {
          type: "p",
          text: "您可以查閱、更正、刪除或停止處理個人資料，並在處理基於同意時撤回同意。可透過服務內功能或寄信給處理者行使權利。",
        },
      ],
    },
    {
      id: "security",
      title: "8. 安全措施",
      blocks: [
        {
          type: "p",
          text: "我們採取與本服務性質相當的技術與組織措施，包括 HTTPS、Firebase Authentication，以及限制讀寫的資料庫規則。",
        },
      ],
    },
    {
      id: "cookies",
      title: "9. Cookie 與本機儲存",
      blocks: [
        {
          type: "p",
          text: "GADTAC 不使用廣告或分析 Cookie。您選擇的語言存放於瀏覽器本機儲存。Firebase Authentication 可能使用瀏覽器儲存以維持登入。",
        },
      ],
    },
    {
      id: "children",
      title: "10. 未滿 14 歲",
      blocks: [
        {
          type: "p",
          text: "GADTAC 不以未滿 14 歲者為對象。在建立可驗證的法定代理人同意程序之前，未滿 14 歲者不得註冊。若發現未滿 14 歲者註冊，我們將刪除該帳號及相關個人資料。",
        },
      ],
    },
    {
      id: "officer",
      title: "11. 隱私聯絡人",
      blocks: [
        {
          type: "ul",
          items: [
            "Imagment Studios — GADTAC 隱私聯絡人",
            `電子郵件：${OPERATOR_EMAILS.join(" / ")}`,
          ],
        },
      ],
    },
    {
      id: "remedy",
      title: "12. 權益侵害救濟",
      blocks: [
        {
          type: "ul",
          items: [
            "個人資訊紛爭調解委員會：1833-6972，www.kopico.go.kr",
            "個人資訊侵害申報中心（KISA）：118，privacy.kisa.or.kr",
            "大檢察廳網路搜查課：1301，www.spo.go.kr",
            "警察廳網路搜查局：182，ecrm.cyber.go.kr",
          ],
        },
      ],
    },
    {
      id: "changes",
      title: "13. 政策變更",
      blocks: [
        {
          type: "p",
          text: "本政策自施行日起適用。如有修改，將於本頁公布新版本及施行日期。現行政策以本頁公布之版本為準。",
        },
      ],
    },
  ],
};

const ja: PrivacyCopy = {
  title: "プライバシーポリシー",
  effectiveDate: "施行日：2026年11月29日  ·  バージョン 1.0",
  operatorCard: {
    heading: "個人情報取扱事業者",
    lines: [
      "Imagment Studios（登記された法人ではない趣味のプロジェクト）",
      "サービス：GADTAC（https://gadtac-88819.web.app および関連 GADTAC ドメイン）",
      `連絡先：${OPERATOR_EMAILS.join(" / ")}`,
      "事業所は設けておらず、問い合わせはメールで受け付けます。",
    ],
  },
  intro:
    "Imagment Studios（以下「運営者」）は、数学の学習・コミュニティサービス GADTAC を運営します。本ポリシーは、個人情報の収集、利用、保管、共有、削除の方法と、利用者の権利を説明します。運営者はサービス提供に必要な範囲でのみ個人情報を取り扱い、個人情報を販売しません。",
  articles: [
    {
      id: "purpose",
      title: "1. 利用目的",
      blocks: [
        {
          type: "p",
          text: "運営者は次の目的で個人情報を取り扱います。法令上の根拠または同意なく、他の目的には利用しません。",
        },
        {
          type: "ul",
          items: [
            "会員登録、認証、ログイン状態の維持、アカウント管理",
            "学習機能の提供：問題、提出、レーティング、連続解答、ノート、コンテスト、チャレンジ",
            "コミュニティ機能の提供：プロフィール、友人、メッセージ、Gamma、フォーラム・チャット、論文、問題集",
            "利用者が公開した投稿の表示",
            "不正利用の防止、セキュリティ、問い合わせ対応、サービス運営",
            "法令上の義務の履行およびサービスに関する案内",
          ],
        },
      ],
    },
    {
      id: "items",
      title: "2. 取り扱う個人情報",
      blocks: [
        {
          type: "p",
          text: "運営者は次の情報を取り扱います。任意項目は入力された場合に限り処理します。",
        },
        {
          type: "ul",
          items: [
            "アカウント：メールアドレス、認証情報または GitHub 識別情報、ニックネーム、言語、利用者 ID",
            "プロフィール（任意）：メール公開設定、学校名、勤務先",
            "利用記録：作成・解答した問題、提出、レーティング、バッジ、連続記録、インベントリ、コイン、ハート、エディタ設定",
            "コミュニティ：投稿、コメント、投票、論文、問題集、Gamma の所属、友人・ブロック、通知、メッセージ",
            "技術情報：アクセス時刻、ブラウザ・端末情報、受託者が運営過程で処理し得るセキュリティ・接続ログ",
          ],
        },
      ],
    },
    {
      id: "retention",
      title: "3. 保管期間",
      blocks: [
        {
          type: "p",
          text: "アカウントが有効な間、個人情報を保管します。退会後、請求から 1 時間以内に運営者が管理するシステム上の個人情報を削除します。ただし次の場合を除きます。",
        },
        {
          type: "ul",
          items: [
            "アカウント、プロフィール、個人ノート、ローカル問題、メッセージ、友人リスト、通知など：退会後 1 時間以内に削除",
            "他の利用者が引き続き必要とする公開コンテンツ（公開済みの問題文など）：サービス内容として残し、第 4 条に従い氏名を置き換える",
            "法令により保存義務がある情報：法定期間に限り保管",
            "受託者のセキュリティログ・バックアップ：当該事業者の方針に従い保管後に破棄または上書き",
          ],
        },
      ],
    },
    {
      id: "erasure",
      title: "4. 退会と削除",
      blocks: [
        {
          type: "p",
          text: "利用者はプロフィールからいつでも退会できます。本人確認の後、請求から 1 時間以内に運営者が管理するシステム上の個人情報を削除します。",
        },
        {
          type: "ul",
          items: [
            "ログイン情報、メール、ニックネーム、学校・勤務先、個人ノート、ローカル問題、インベントリなどの個人記録は削除します。",
            "他の利用者に表示し続ける公開オブジェクト（作者、解答者、コメント、論文、Gamma 投稿など）に残る氏名は “Nameless Scholar”（日本語では「名もなき学者」）に置き換えます。",
            "退会したプロフィールは閲覧できなくなります。退会は取り消せません。同じメールで再登録した場合は新しい利用者として扱います。",
            "メールで削除を請求することもできます。本人確認の後、同じ手続を適用します。",
          ],
        },
      ],
    },
    {
      id: "sharing",
      title: "5. 第三者提供",
      blocks: [
        {
          type: "p",
          text: "運営者は個人情報を販売しません。利用者が依頼したサービスの提供、同意がある場合、または法令が求めるもしくは許す場合を除き、第三者に提供しません。",
        },
      ],
    },
    {
      id: "processors",
      title: "6. 委託および国外移転",
      blocks: [
        {
          type: "ul",
          items: [
            "Google LLC / Google Cloud / Firebase：認証、Cloud Firestore、ホスティングおよび関連セキュリティログ。本プロジェクトの Firestore は東京（asia-northeast1）です。",
            "GitHub, Inc.：GitHub ログインを選択した場合。",
          ],
        },
      ],
    },
    {
      id: "rights",
      title: "7. 利用者の権利",
      blocks: [
        {
          type: "p",
          text: "利用者は、自己の個人情報の開示、訂正、削除、利用停止を求めることができ、同意に基づく取扱いについては同意を撤回できます。サービス内の機能または運営者へのメールで請求できます。",
        },
      ],
    },
    {
      id: "security",
      title: "8. 安全管理措置",
      blocks: [
        {
          type: "p",
          text: "運営者は、HTTPS、Firebase Authentication、データベースのセキュリティルールなど、本サービスの性質に応じた安全管理措置を講じます。",
        },
      ],
    },
    {
      id: "cookies",
      title: "9. Cookie およびローカルストレージ",
      blocks: [
        {
          type: "p",
          text: "GADTAC は広告・分析目的の Cookie を使用しません。選択した言語はブラウザのローカルストレージに保存されます。Firebase Authentication はログイン維持のためにブラウザストレージを使用することがあります。",
        },
      ],
    },
    {
      id: "children",
      title: "10. 14 歳未満",
      blocks: [
        {
          type: "p",
          text: "GADTAC は 14 歳未満の方を対象としません。保護者の同意確認手続が整うまで、14 歳未満の方は登録できません。14 歳未満の登録が判明した場合、当該アカウントと関連する個人情報を削除します。",
        },
      ],
    },
    {
      id: "officer",
      title: "11. 個人情報に関する連絡先",
      blocks: [
        {
          type: "ul",
          items: [
            "Imagment Studios — GADTAC プライバシー担当",
            `メール：${OPERATOR_EMAILS.join(" / ")}`,
          ],
        },
      ],
    },
    {
      id: "remedy",
      title: "12. 権利侵害への救済",
      blocks: [
        {
          type: "ul",
          items: [
            "個人情報紛争調整委員会：1833-6972、www.kopico.go.kr",
            "個人情報侵害申告センター（KISA）：118、privacy.kisa.or.kr",
            "大検察庁サイバー捜査課：1301、www.spo.go.kr",
            "警察庁サイバー捜査局：182、ecrm.cyber.go.kr",
          ],
        },
      ],
    },
    {
      id: "changes",
      title: "13. 本ポリシーの変更",
      blocks: [
        {
          type: "p",
          text: "本ポリシーは施行日から適用します。変更する場合は、本ページに新しい版と施行日を掲載します。現行のポリシーは常に本ページの版です。",
        },
      ],
    },
  ],
};

const copies: Record<LanguageCode, PrivacyCopy> = {
  en,
  ko,
  "ko-HJ": ko,
  "zh-CN": zhCN,
  "zh-TW": zhTW,
  ja,
};

export function getPrivacyCopy(language: LanguageCode): PrivacyCopy {
  return copies[language] ?? copies.en;
}
