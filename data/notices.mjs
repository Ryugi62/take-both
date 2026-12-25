// The one place where a clause from a Korean government notice becomes a rule.
// `ko` is copied from the notice, `line` is the entry in the notice's own list that names the other programme.
// tests/quotes.test.mjs checks every Korean string against the text of the notice it came from.
//
// kinds
//   past_no    signed `on` in any earlier year  -> cannot take this programme
//   past_if    signed `on` in any earlier year  -> depends on `cond`
//   past_yes   the notice itself says an earlier `on` is fine (`cond`, `helps` optional)
//   other_year the notice's default for programmes of another programme year
//   year_no    the notice names `on` as not allowed in the same programme year
//   year_all   the notice bars same-year central-government startup funding in general, without naming it
//   year_scope the notice's general same-year exclusion reaches only the programmes in `scope`, so it bars
//              neither this programme nor any other one here. Not a ban and not a permission.
//   year_listed_only the notice says a programme that is not on its own list may be run at the same time,
//              so for anything it does not name it is a permission. `scope` says where the list is.
//   year_yes   the notice says same-year funding is allowed
//   cap        at most `max` earlier agreements out of `on`
//
// `page` and `listPage` count the notice's own file. Where the number printed on the paper is a
// different one, `paper` and `paperList` carry it, because that is the number a reader looks for.

const KISED_YEAR = "2026년 중소벤처기업부 및 타 중앙정부·공공기관의 ‘창업사업화 지원사업*’에 선정되어 사업을 수행 중인 자(기업)";
const KISED_YEAR_EN = "Anyone selected for, and now running, a 2026 startup commercialisation programme of the Ministry of SMEs or another central government body is excluded.";
const KISED_OTHER = "’26년도 이전의 창업사업화 지원사업은 협약 시작‧종료일 등 협약 잔여기간에 관계없이 신청 가능";
const KISED_OTHER_EN = "Programmes from before 2026 do not block an application, whatever time is left on that agreement.";
const EVER = "사업연도를 불문하고, [붙임2]에 명시된 사업에 선정되어 협약을 체결";
const EVER_EN = "Anyone who ever signed an agreement under a listed programme, in any year, is excluded.";

const year = (page, listPage, on, ko = KISED_YEAR) => [
  { kind: "year_no", page, listPage, ko, en: KISED_YEAR_EN, on },
  { kind: "year_all", page, ko, en: KISED_YEAR_EN },
];

const ONE_LETTER_EN = "If you have already sent the commitment letter for another Startup Agency programme or for the Youth or Global Startup Academy, only the first one can be signed.";
const oneLetter = (page, ko) => ({ kind: "year_no", page, ko, en: ONE_LETTER_EN, on: { global: "창업성공패키지(청년창업사관학교, 글로벌창업사관학교)" } });
const ONE_LETTER_TABLE = "에 이미 ‘협약체결확약서’를 제출하여 협약체결 예정인 사업이 있는 경우, 최초 ‘협약체결확약서’를 제출한 1개의 사업만 협약체결(수행)이 가능합니다.";

export const SITES = {
  kised: { name: "Startup Agency desk", agency: "Korea Institute of Startup & Entrepreneurship Development", agencyKo: "창업진흥원", network: "startup_agency_desk" },
  kosme: { name: "SME Corp desk", agency: "Korea SMEs and Startups Agency", agencyKo: "중소벤처기업진흥공단", network: "sme_corp_desk" },
  semas: { name: "Small Business desk", agency: "Small Enterprise and Market Service", agencyKo: "소상공인시장진흥공단", network: "small_business_desk" },
  city: { name: "Startup City desk", agency: "Startup City project, Ministry of SMEs and Startups", agencyKo: "창업도시 조성 프로젝트", network: "startup_city_desk" },
};

const n = (sn, no, date, title) => ({ sn, no, date, title, url: `https://www.k-startup.go.kr/web/contents/bizpbanc-deadline.do?schM=view&pbancSn=${sn}` });

export const PROGRAMMES = [
  {
    id: "pre", site: "kised", en: "Pre-Startup Package", ko: "예비창업패키지", who: "People who have not registered a business yet", pays: "about ₩40M on average",
    notice: n("176458", "2026-207", "2026-03-24", "2026 예비창업패키지 예비창업자 수정 모집공고(2차)"),
    rules: [
      { kind: "past_no", page: 5, listPage: 20, ko: EVER, en: EVER_EN, on: {
        early: "초기창업패키지(실험실특화 포함)", scaleup: "창업도약패키지 사업화지원", youth: "창업성공패키지 청년창업사관학교", global: "창업성공패키지 글로벌창업사관학교", univ: "창업중심대학" } },
      { kind: "past_if", page: 5, listPage: 20, ko: EVER, en: EVER_EN, on: { pre: "예비창업패키지(생애최초·공공기술 창업사업화 포함)" }, cond: "Only if your earlier Pre-Startup Package was rated best (최우수) and you are 39 or younger." },
      ...year(5, 21, { early: "초기창업패키지(일반형)", scaleup: "창업도약패키지(일반형)", univ: "창업중심대학", restart: "재도전성공패키지", youth: "창업성공패키지(청년창업사관학교, 글로벌창업사관학교, 딥테크", global: "창업성공패키지(청년창업사관학교, 글로벌창업사관학교, 딥테크", invest: "초기창업패키지(투자연계형)" }, "2026년 중앙정부·공공기관 창업사업화 지원사업 수행 중인 자(기업)"),
      { kind: "other_year", page: 12, ko: KISED_OTHER, en: KISED_OTHER_EN },
    ],
  },
  {
    id: "early", site: "kised", en: "Early-Stage Package", ko: "초기창업패키지", who: "Companies up to 3 years old", pays: "up to ₩100M",
    notice: n("176019", "2026-38", "2026-01-23", "2026년도 초기창업패키지(일반형) 창업기업 모집공고"),
    rules: [
      { kind: "past_no", page: 6, listPage: 25, ko: "사업연도를 불문하고, [붙임4-2]에 명시된 사업에 선정되어 협약을 체결했던 이력이 있는 자(기업)", en: EVER_EN, on: {
        early: "초기창업패키지(실험실특화 포함)", scaleup: "창업도약패키지", youth: "창업성공패키지 (청년창업사관학교, 글로벌 창업사관학교)", global: "창업성공패키지 (청년창업사관학교, 글로벌 창업사관학교)" } },
      { kind: "past_if", page: 6, listPage: 25, ko: "사업연도를 불문하고, [붙임4-2]에 명시된 사업에 선정되어 협약을 체결했던 이력이 있는 자(기업)", en: EVER_EN, on: { univ: "창업중심대학 (초기 창업기업, 도약기 창업기업, 레전드50+, 실험실특화형, 딥테크특화)" }, cond: "Blocked if you were in its early, growth, Legend50+, lab or deep-tech track. The pre-founder track is not on the list." },
      { kind: "cap", max: 2, page: 6, listPage: 25, ko: "중소벤처기업부 창업사업화 지원사업[붙임4-1]에 총 3회 이상 선정되어 협약을 체결했던 이력이 있는 자(기업)", en: "Anyone with three or more earlier agreements from the listed programmes is excluded.", on: { pre: "예비창업패키지", early: "초기창업패키지", scaleup: "창업도약패키지", univ: "창업중심대학" } },
      ...year(6, 26, { pre: "예비창업패키지", scaleup: "창업도약패키지(일반형)", univ: "창업중심대학", restart: "재도전성공패키지", youth: "창업성공패키지(청년창업사관학교)", invest: "초기창업패키지(투자연계형)" }),
      oneLetter(12, ONE_LETTER_TABLE),
      { kind: "other_year", page: 14, ko: KISED_OTHER, en: KISED_OTHER_EN },
    ],
  },
  {
    id: "scaleup", site: "kised", en: "Scale-Up Package", ko: "창업도약패키지", who: "Companies 3 to 7 years old", pays: "up to ₩200M",
    notice: n("176065", "2026-39", "2026-01-23", "2026년도 창업도약패키지(일반형) 창업기업 모집공고"),
    rules: [
      { kind: "past_no", page: 6, listPage: 19, ko: "사업연도를 불문하고, [붙임2-2]에 명시된 사업에 선정되어 협약을 체결했던 이력이 있는 자(기업)", en: EVER_EN, on: { scaleup: "창업도약패키지 사업화지원" } },
      { kind: "past_if", page: 6, listPage: 19, ko: "사업연도를 불문하고, [붙임2-2]에 명시된 사업에 선정되어 협약을 체결했던 이력이 있는 자(기업)", en: EVER_EN, on: { univ: "창업중심대학(도약기 창업기업)" }, cond: "Blocked if you were in its growth track. Other tracks are not on the list." },
      { kind: "past_yes", page: 2, ko: "업력 미충족 기업 중 ’23~’25년 초기창업패키지, ’23~’25년 재도전성공패키지,", en: "Companies too young for this programme can still apply on a fast track if they took part in one of these in 2023 to 2025 and meet the annex 5 conditions.", on: { early: "’23~’25년 초기창업패키지", restart: "’23~’25년 재도전성공패키지" }, helps: "It can even open a fast track." },
      { kind: "cap", max: 2, page: 6, listPage: 19, ko: "중소벤처기업부 창업사업화 지원사업[붙임 2-1]에 총 3회 이상 선정되어 협약을 체결했던 이력이 있는 자(기업)", en: "Anyone with three or more earlier agreements from the listed programmes is excluded.", on: { pre: "예비창업패키지", early: "초기창업패키지", scaleup: "창업도약패키지", univ: "창업중심대학" } },
      ...year(6, 20, { pre: "예비창업패키지", early: "초기창업패키지(일반형)", univ: "창업중심대학", restart: "재도전성공패키지", youth: "창업성공패키지(청년창업사관학교)", invest: "창업도약패키지(투자연계형)" }),
      oneLetter(11, ONE_LETTER_TABLE),
      { kind: "other_year", page: 13, ko: KISED_OTHER, en: KISED_OTHER_EN },
    ],
  },
  {
    id: "univ", site: "kised", en: "Startup University", ko: "창업중심대학", who: "Pre-founders and companies up to 7 years old", pays: "up to ₩100M",
    notice: n("176503", "2026-205", "2026-03-03", "2026년도 창업중심대학 지역기반 (예비)창업기업 모집공고(수정)"),
    rules: [
      { kind: "cap", max: 2, page: 6, listPage: 18, ko: "사업연도를 불문하고, [붙임2]에 명시된 중소벤처기업부 창업사업화 지원사업에 총 3회 이상 선정되어 협약을 체결했던 이력이 있는 자(기업)", en: "Anyone with three or more earlier agreements from the listed programmes, in any year, is excluded.", on: { pre: "예비창업패키지", early: "초기창업패키지(실험실 특화형 포함)", scaleup: "창업도약패키지", univ: "창업중심대학" } },
      ...year(6, 19, { pre: "예비창업패키지", early: "초기창업패키지", scaleup: "창업도약패키지(일반형)", restart: "재도전성공패키지", youth: "창업성공패키지(청년창업사관학교)" }),
      oneLetter(10, ONE_LETTER_TABLE),
      { kind: "other_year", page: 13, ko: KISED_OTHER, en: KISED_OTHER_EN },
    ],
  },
  {
    id: "restart", site: "kised", en: "Restart Package", ko: "재도전성공패키지", who: "Founders who closed a business and are starting again", pays: "up to ₩100M",
    notice: n("175869", "2026-87", "2026-02-10", "2026년도 재도전성공패키지 예비재창업자 및 재창업기업 모집공고"),
    rules: [
      { kind: "past_no", page: 5, listPage: 18, ko: "사업연도를 불문하고, [붙임2]에 명시된 사업에 선정되어 협약을 체결했던 이력이 있는 자(기업)", en: EVER_EN, on: { restart: "재도전성공패키지" } },
      ...year(5, 19, { pre: "예비창업패키지", early: "초기창업패키지(일반형)", scaleup: "창업도약패키지(일반형)", univ: "창업중심대학", youth: "창업성공패키지(청년창업사관학교)", invest: "초기창업패키지(투자연계형)" }),
      oneLetter(9, ONE_LETTER_TABLE),
      { kind: "other_year", page: 13, ko: KISED_OTHER, en: KISED_OTHER_EN },
    ],
  },
  {
    id: "youth", site: "kosme", en: "Youth Startup Academy", ko: "청년창업사관학교", who: "Founders aged 39 or younger, companies up to 3 years old", pays: "up to ₩100M",
    notice: n("176107", "2026-60", "2026-01-30", "2026년도 창업성공패키지[청년창업사관학교] 기본과정 입교생 모집공고"),
    rules: [
      { kind: "past_no", page: 13, listPage: 25, ko: "중소벤처기업부의 창업사업화 지원사업*을 통해 지원받은 자(기업), 기 선정되어 사업수행 중인 자(기업)는 신청이 불가하나,", en: "Anyone already funded by a listed Ministry of SMEs commercialisation programme cannot apply.", on: {
        youth: "창업성공패키지(舊 청년창업사관학교, 글로벌창업사관학교)", global: "창업성공패키지(舊 청년창업사관학교, 글로벌창업사관학교)", early: "초기창업패키지(舊 창업선도대학 육성사업)", scaleup: "창업도약패키지", restart: "재도전성공패키지" } },
      { kind: "past_if", page: 13, listPage: 25, ko: "중소벤처기업부의 창업사업화 지원사업*을 통해 지원받은 자(기업), 기 선정되어 사업수행 중인 자(기업)는 신청이 불가하나,", en: "Anyone already funded by a listed Ministry of SMEs commercialisation programme cannot apply.", on: { univ: "단, 예비창업자로 지원받은 경우 지원가능(동시수행은 불가)" }, cond: "Allowed only if you were funded as a pre-founder. Any other track blocks you." },
      { kind: "past_yes", page: 13, ko: "예비창업패키지 수행완료(협약종료)자는 신청 가능", en: "People who completed the Pre-Startup Package may apply.", on: { pre: "예비창업패키지 수행완료(협약종료)자는 신청 가능" }, cond: "The earlier agreement must have ended. Another clause (p. 23) excludes a project identical to one the ministry already funded." },
      { kind: "year_no", page: 23, listPage: 24, ko: KISED_YEAR, en: KISED_YEAR_EN, on: {
        pre: "예비창업패키지, 초기창업패키지, 창업도약패키지", early: "예비창업패키지, 초기창업패키지, 창업도약패키지", scaleup: "예비창업패키지, 초기창업패키지, 창업도약패키지", restart: "재도전성공패키지", univ: "창업중심대학", global: "글로벌창업사관학교", local: "로컬크리에이터육성사업" } },
      { kind: "year_all", page: 13, ko: "중복신청은 가능하나, 최종선정 및 협약체결은 1개** 사업만 가능", en: "You may apply to several, but only one agreement can be signed.", },
      { kind: "other_year", page: 23, ko: "공고사업과 ‘동일연도’ 사업화 관련 지원사업이 아닌 경우 또는 지자체 지원 사업은 협약의 시작·종료일 등 협약 잔여기간과 관계없이 신청 가능", en: "Funding from another programme year does not block an application, whatever time is left on that agreement.", cond: "Another clause (p. 23) excludes a project identical to one the ministry already funded." },
    ],
  },
  {
    id: "global", site: "kosme", en: "Global Startup Academy", ko: "글로벌창업사관학교", who: "Founders aged 39 or younger, companies up to 7 years old", pays: "up to ₩200M",
    notice: n("176102", "2026-62", "2026-01-30", "2026년도 창업성공패키지(글로벌창업사관학교) 입교기업 모집공고"),
    rules: [
      { kind: "year_no", page: 11, ko: "‘청년창업사관학교’와 ‘글로벌창업사관학교’ 및 ‘딥테크창업사관학교’는 동시 신청이 가능하나 최종선정 및 협약체결은 택1 필수", en: "You may apply to the Youth, Global and Deep-Tech academies together, but can sign with only one.", on: { youth: "‘청년창업사관학교’와 ‘글로벌창업사관학교’" } },
      { kind: "year_scope", page: 20, listPage: 21, ko: "2026년 중소벤처기업부 및 타 중앙정부·공공기관의 ‘글로벌 관련 지원사업*’에 선정되어 사업을 수행 중인 자(기업), [참고 5] 참고", en: "Anyone running a 2026 global-related support programme of the ministry or another central body is excluded.",
        scope: "global-related programmes, the twelve listed on page 21",
        cond: "If a ministry notice for one startup programme names the Global Startup Academy as not allowed together, that notice's rule applies (p. 21)." },
      { kind: "other_year", page: 11, ko: "기 선정된 창업지원사업과 새로 신청하는 창업지원사업간 사업연도가 상이할 경우, 사업 수행여부, 잔여 협약기간에 관계없이 신청가능", en: "If the two programmes are from different programme years, you may apply whatever the state of the earlier one.", cond: "Another clause (p. 20) excludes a project identical to one the ministry already funded." },
    ],
  },
  {
    id: "local", site: "semas", en: "Local Business Growth", ko: "로컬기업 육성", who: "Small businesses built on local culture or resources", pays: "up to ₩50M",
    notice: n("176939", "", "2026-03-27", "「2026년 소상공인 도약 지원 사업」 모집 공고(연장)"),
    rules: [
      { kind: "past_no", page: 4, ko: "‘20~‘25년 로컬크리에이터(개인) 육성사업에 선정되어 지원 받은 경우", en: "Anyone supported by the individual Local Creator programme in 2020 to 2025 is excluded.", on: { local: "로컬크리에이터(개인) 육성사업" } },
      { kind: "year_no", page: 6, listPage: 32, ko: "중소벤처기업부산하기관또는타부처정부의 지원사업에서이하해당사업은동시에수행불가", en: "The programmes listed below cannot be run at the same time as this one.", on: {
        strong: "강한소상공인 성장지원", kexport: "글로벌 소상공인(K-소상공인) 육성", pre: "예비창업패키지", early: "초기창업패키지(일반형)", scaleup: "창업도약패키지(일반형)", univ: "창업중심대학", restart: "재도전성공패키지", youth: "창업성공패키지(청년창업사관학교)", invest: "초기창업패키지(투자연계형)" } },
    ],
  },
  {
    id: "strong", site: "semas", en: "Strong Small Business", ko: "강한소상공인 성장지원", who: "Small businesses ready to grow into companies", pays: "up to ₩100M",
    notice: n("176939", "", "2026-03-27", "「2026년 소상공인 도약 지원 사업」 모집 공고(연장)"),
    rules: [
      { kind: "past_if", page: 4, ko: "’22~25년 강한 소상공인 기 선정기업 중 다음에 해당되는 경우 신청 제한", en: "Some companies selected in 2022 to 2025 cannot apply again.", on: { strong: "강한 소상공인 기 선정기업" }, cond: "Blocked if selected in 2022, in the 2023 lifestyle or local-brand type, or in track I of 2024 to 2025." },
      { kind: "year_no", page: 6, listPage: 32, ko: "중소벤처기업부산하기관또는타부처정부의 지원사업에서이하해당사업은동시에수행불가", en: "The programmes listed below cannot be run at the same time as this one.", on: {
        local: "로컬기업 육성", kexport: "글로벌 소상공인(K-소상공인) 육성", pre: "예비창업패키지", early: "초기창업패키지(일반형)", scaleup: "창업도약패키지(일반형)", univ: "창업중심대학", restart: "재도전성공패키지", youth: "창업성공패키지(청년창업사관학교)", invest: "초기창업패키지(투자연계형)" } },
    ],
  },
  {
    id: "kexport", site: "semas", en: "K-Small Business Export", ko: "글로벌 소상공인(K-소상공인) 육성", who: "Small businesses that already export or are ready to", pays: "up to ₩100M",
    notice: n("177438", "", "2026-04-20", "「2026년 글로벌 소상공인(K-소상공인) 육성 사업」 소상공인 모집 공고"),
    rules: [
      { kind: "past_yes", page: 1, ko: "신사업창업사관학교 졸업기업, 로컬크리에이터 육성 수혜업체, 강한 소상공인 선정기업,", en: "Having taken one of these programmes is itself one way to qualify.", on: { local: "로컬크리에이터 육성 수혜업체", strong: "강한 소상공인 선정기업" }, helps: "It is one of the ways to qualify." },
      { kind: "year_no", page: 4, paper: 7, listPage: 8, paperList: 15, ko: "중소벤처기업부 산하기관 또는 타부처 정부의 지원사업과 당해년도 동시에 수행 불가", en: "It cannot be run in the same year as support from ministry agencies or other ministries.", on: { local: "(舊 로컬크리에이터 육성, 강한 소상공인 지원사업)", strong: "강한 소상공인 육성지원" } },
      { kind: "year_all", page: 4, paper: 7, ko: "중소벤처기업부 산하기관 또는 타부처 정부의 지원사업과 당해년도 동시에 수행 불가", en: "It cannot be run in the same year as support from ministry agencies or other ministries." },
    ],
  },
  {
    id: "invest", site: "city", en: "Investment-Linked Package", ko: "투자연계형 창업패키지", who: "Funded startups in, or moving to, one of four Startup Cities", pays: "up to ₩150M",
    notice: n("178194", "2026-403", "2026-06-22", "2026년 ｢창업도시 조성 프로젝트｣ 창업기업 통합공고"),
    rules: [
      { kind: "past_if", page: 6, ko: "창업사업화 지원사업 중 다음의 사업에 선정 및 협약 체결 이력이 있는 자(기업)", en: "Anyone who ever signed an agreement under a listed programme is excluded.", on: { early: "초기창업패키지(일반, 딥테크특화형 등 초기창업패키지 전체)" }, cond: "Blocks the early-stage track. The growth track lists only the Scale-Up Package." },
      { kind: "past_if", page: 6, ko: "창업사업화 지원사업 중 다음의 사업에 선정 및 협약 체결 이력이 있는 자(기업)", en: "Anyone who ever signed an agreement under a listed programme is excluded.", on: { scaleup: "창업도약패키지(일반, 딥테크특화형 등 창업도약패키지 전체)" }, cond: "Blocks the growth track. The early-stage track lists only the Early-Stage Package." },
      { kind: "year_no", page: 12, listPage: 16, ko: "투자연계형창업패키지는’26년중소벤처기업부및타중앙정부, 공공기관의창업사업화지원사업과동시수행(협약체결) 불가", en: "It cannot be run together with another 2026 central-government startup commercialisation programme.", on: {
        pre: "예비창업패키지", early: "초기창업패키지(일반형)", scaleup: "창업도약패키지(일반형)", univ: "창업중심대학", restart: "재도전성공패키지", youth: "창업성공패키지(청년창업사관학교)" } },
      { kind: "year_no", page: 12, ko: "지역창업패키지는 타 창업사업화와 동시수행 가능하나, 투자연계형 창업패키지와 동시수행 불가", en: "The Regional Startup Package can run together with other startup programmes, but not with this one.", on: { region: "투자연계형 창업패키지와 동시수행 불가" } },
      { kind: "year_listed_only", page: 12, listPage: 16, ko: "동시수행이 불가한 중앙정부, 공공기관의 창업사업화 지원사업은 ｢참고1. 2026년 동시수행 불가 창업지원사업 목록｣에서 확인(목록에 포함되지 않은 사업은 동시수행 가능)", en: "The programmes that cannot be run together are the ones on the list; a programme that is not on the list can be run together.",
        scope: "the 34 programmes listed on page 16 (numbered to 36, with 5 and 8 missing)" },
      { kind: "other_year", page: 6, ko: "현재 수행 중인 창업지원사업의 연도가 2026년이 아닌 경우 사업 선정·수행 여부, 잔여 협약기간에 관계 없이 신청·선정 가능", en: "If the programme you are running is not a 2026 one, you may apply whatever time is left on it." },
    ],
  },
  {
    id: "region", site: "city", en: "Regional Startup Package", ko: "지역창업패키지", who: "Startups in, or moving to, one of four Startup Cities", pays: "up to ₩400M",
    notice: n("178194", "2026-403", "2026-06-22", "2026년 ｢창업도시 조성 프로젝트｣ 창업기업 통합공고"),
    rules: [
      { kind: "year_no", page: 12, ko: "지역창업패키지는 타 창업사업화와 동시수행 가능하나, 투자연계형 창업패키지와 동시수행 불가", en: "It can run together with other startup programmes, but not with the Investment-Linked Package.", on: { invest: "투자연계형 창업패키지와 동시수행 불가" } },
      { kind: "year_yes", page: 16, ko: "지역창업패키지(지역성장·이전)는 동시수행 불가 사업 없음", en: "For the Regional Startup Package there is no programme that cannot be run at the same time." },
      { kind: "other_year", page: 6, ko: "현재 수행 중인 창업지원사업의 연도가 2026년이 아닌 경우 사업 선정·수행 여부, 잔여 협약기간에 관계 없이 신청·선정 가능", en: "If the programme you are running is not a 2026 one, you may apply whatever time is left on it." },
    ],
  },
];
