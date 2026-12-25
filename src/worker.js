/**
 * 🍇 PODOLANG RELAY — 전화 통역 (Twilio ConversationRelay 방식)
 * Cloudflare Workers + Durable Object · v8.8
 *
 * v8.8 (2026-12-25): 🚫 통역톡 전화통역(/api/rt/start)도 제재 대상국 번호는 걸지 않음 — 북한(+850)·이란(+98)·시리아(+963)·쿠바(+53)·러시아(+7, 카자흐스탄 +76·+77 은 제외)·벨라루스(+375)·베네수엘라(+58). 다른 나라·미국·캐나다는 그대로 (AI 전화는 AI_INTL 표에 없어서 원래 막힘)
 * v8.7 (2026-12-24): 🌏 해외 AI 전화를 coverfo 로그인 기능을 쓸 수 있는 나라만 (coverfo v820) — 일본·대만·싱가포르·필리핀·아랍에미리트·호주·뉴질랜드·멕시코·콜롬비아 9개 나라. 유럽 25개 나라·베트남·튀르키예·브라질은 AI_ON 에서 빼서 '서비스 준비 중' 안내 (AI_INTL 표·요금은 그대로 둠)
 * v8.6 (2026-12-20): 🌏 해외 AI 전화 4개 나라 더함 (coverfo v787) — 룩셈부르크(+352)·아이슬란드(+354)·에스토니아(+372)·몰타(+356) → 한국 + 37개 나라. AI_INTL 표에 넣고 AI_ON 에 켬 (요금은 다른 새 나라처럼 Twilio 가격으로 계산)
 * v8.5 (2026-12-18): 🌏 해외 AI 전화 1차 33개 나라만 다시 켬 (coverfo v762) — 일본·대만·베트남·싱가포르·필리핀·아랍에미리트·튀르키예·폴란드·체코·헝가리·불가리아·크로아티아·슬로베니아·영국·독일·프랑스·이탈리아·스페인·네덜란드·벨기에·오스트리아·스위스·포르투갈·아일랜드·스웨덴·덴마크·노르웨이·그리스·호주·뉴질랜드·멕시코·브라질·콜롬비아 (AI_ON). 중국(Twilio 본토 발신 불가)·핀란드(Twilio 자동 전화 불허)는 AI_INTL 표에서 뺌. 미국·캐나다(+1)·인도·미얀마는 그대로 막음
 * v8.4 (2026-12-18): 🌏 해외 번호 AI 전화 끔 — 한국 번호만 (coverfo v760 · 나라별 법·통신 규정 확인 전까지). AI_ABROAD_OFF=false 로 다시 켤 수 있음
 * v8.3 (2026-12-18): 🇮🇳 인도(+91)·🇲🇲 미얀마(+95) 번호로도 AI 전화 안 함 — 인도 TRAI 2026 A2P(AI·자동 음성) 전화 사전 신고 의무 · 미얀마 통신 차단·제재 위험 (coverfo v759)
 * v8.2 (2026-12-18): 🇺🇸 미국·캐나다(+1, 괌·사이판·푸에르토리코 포함) 번호로는 AI 전화 안 함 — 미국 TCPA·캐나다 규정상 AI 음성 전화는 상대 동의가 필요 (coverfo v758)
 * v8.1 (2026-12-17): ⏰ 예약 전화(나중에 걸기) 끝냄 — 새 예약은 받지 않고, 이미 잡혀 있던 예약도 그 시간에 걸지 않음(받은 결과함에 '걸지 않음'으로 남김).
 *        통화는 이용자가 화면에서 [전화 맡기기]를 누를 때만 (coverfo v755)
 * v8.0 (2026-12-16): 예전 형식(booking 만 오고 task 없음) 예약 전화도 AI 대답이 되게 — aiBooking 결과에 kind·questions 등 빈 값을 채움
 *        (전에는 aiSystem 이 b.questions.join 에서 멈춰 매 턴 "다시 연락드릴게요"로 끝났음 · 지금 /call/ 화면은 늘 task 를 보내 영향 없었음)
 * v7.9 (2026-12-15): 🌏 AI 전화 나라 넓히기 + 안전
 *   · coverfo 에 등록된 나라(제재 대상 KP·RU·BY 등 제외) 가게·업체 번호로 AI 전화 — AI_INTL 표 (그 나라 말을 Twilio 가 못 하면 영어로)
 *   · 외국 번호는 유선(가게 대표번호)만: Twilio Lookup 회선 종류(line_type_intelligence)가 landline·fixedVoip·tollFree·uan·sharedCost 일 때만 건다
 *     (휴대폰·개인 번호·모르는 번호는 걸지 않음 — 미국 FCC 2024: AI 목소리로 휴대폰·가정집에 걸려면 받는 사람 사전 동의 필요) · KV lt:<번호> 30일
 *   · 새 나라 요금: Twilio 가격 API(pricing v2 Voice Numbers)의 그 번호 분당 요금으로 1분 = 6 + 반올림(원가 USD × 1,500원 × 1.5 ÷ 99원) 크레딧
 *     (예전 5개 나라 미국 6 · 일본 7 · 태국 8 · 베트남 13 · 중국 12 는 그대로 — 그 번호 원가로 계산한 값이 더 크면 큰 값 · 예: +1 카리브해 나라) · KV pr:<번호> 7일
 *   · /api/ai/rate {uid,to} → 통화 전에 화면에 요금·말·걸 수 있는지 (한 사람 하루 40번)
 *   · ⏹ 끊기: 신호가 가는 중(queued·ringing)이어도 끊기게 Status=canceled 를 먼저 보내고 Status=completed
 *   · Twilio 나라 허용(Geo permissions)이 꺼진 나라면 그렇게 알려 줌
 *
 * v7.8 (2026-12-07): ⏰ 정해진 시간에 걸기
 *   · /api/ai/schedule {op:add|list|del} — 이용자마다 Durable Object 하나(sched:<u>)가 알람으로 그 시간에 aiStart 를 부른다
 *   · 걸 수 있는 시간: 지금부터 2분 뒤 ~ SCHED_MAX_H(11)시간 안 (coverfo 지갑 표가 12시간이라 통화가 끝나 차감될 때까지 유효해야 함)
 *     · 그 시간이 밤 9시~아침 8시(외국은 그 나라 시각)면 받지 않음 · 한 사람 대기 중 최대 SCHED_MAX(5)개 · 여러 곳 비교는 예약 안 됨
 *   · 결과(또는 못 건 이유)는 📩 받은 결과함(ib:<u>:…)에 남는다 — 화면 /api/ai/inbox
 * v7.7 (2026-12-06): 📞 AI 전화 넓히기 3
 *   · 📩 다시 걸려 온 전화: AI가 건 번호에서 CB_HOURS(48시간) 안에 Twilio 번호로 다시 걸면 (/twiml/in — Twilio 번호의 "A call comes in" 주소)
 *     확인된 내 휴대폰으로 연결 (밤 9시~아침 8시·외국 번호는 연결 없이) · 안 받거나 확인된 번호가 없으면 포도야가 받아서 전할 말을 받아 적음
 *     → KV ib:<u>:<시각> (7일) · 화면은 /api/ai/inbox {op:list|del} · 이 전화는 이용자 크레딧을 쓰지 않음 (최대 CB_MAX_MIN 분)
 *   · 👤 이용자별 하루 한도: 한 사람이 하루 AI_USER_DAY(20)통까지 (KV aiu:<u>:<날짜>)
 *   · 화면이 보내는 label(내가 말한 말 · 카카오 장소 이름 아님)을 다시 걸려 온 전화 기록에 붙임
 * v7.6 (2026-12-06): 📞 AI 전화 넓히기 2
 *   · 🚫 다시 걸지 않는 번호: 거절한 번호는 KV optout:번호 = {u:누가 받은 거절, at} · oo:<u>:<번호> 로 내 목록.
 *     /api/ai/optout {op:list|clear} — 거절을 받은 그 이용자만, "번호 주인이 다시 받겠다고 했어요" 확인(agree) 후에 풀 수 있다
 *   · 🎧 ARS·대기 대신 + 상담원 받으면 나 연결 (고객센터·기관, 한국 번호만):
 *     포도야가 ARS 메뉴를 듣고 번호(1~2자리, 0-9 * #)만 누른다(sendDigits) · 대기는 최대 AI_HOLD_SEC(60초) ·
 *     상담원이 받으면 "손님 연결" 인사 후 <Connect action> → <Dial> 로 확인된 내 휴대폰에 건다 (받으면 안내 한마디 후 연결)
 *     요금: 연결된 시간은 1분 AI_BRIDGE_CD(8) 크레딧 (전체 통화 6 + 연결 시간 2 추가) · 한 통화 최대 AI_BRIDGE_MAX_MIN(30)분
 *     내 번호 확인 /api/ai/me {op:call|check|get|forget}: 포도야가 내 번호로 전화해 숫자 2자리를 불러 주고 화면에 넣으면 확인 (KV me:<u>, 1년)
 *   · 🌏 외국어 전화: 일본(+81)·미국(+1)·태국(+66)·베트남(+84)·중국(+86) 가게·업체 번호.
 *     포도야가 그 나라 말로 통화하고 화면에는 한국어 자막(say_ko·heard_ko) · 결과도 한국어 ·
 *     밤 9시~아침 8시는 그 나라 시각으로 막음 · 나라별 크레딧/분 AI_INTL (KV rate:<CallSid> 로 차감 때 씀)
 *   · 소리(talk-live)에서 목적을 말하면 화면이 종류를 스스로 고른다 (화면 쪽)
 * v7.5 (2026-12-06): 📞 AI 전화를 예약 밖으로 — 목적별 전화 6가지 (task.kind)
 *   book 예약 · change 예약 변경·취소 · ask 물어보기 · quote 견적 · cs 고객센터 문의 · public 기관 일반 문의
 *   · 결과에 answers(질문별 답) · facts(가격·날짜·접수번호·담당자·시간)를 붙여 화면으로 보낸다 (result: confirmed|done|failed|handoff)
 *   · ✋ 끼어들기: 화면이 통화 중 {type:'hint'} 를 보내면 포도야가 다음 말부터 반영
 *   · 안전: 밤 9시~아침 8시(한국 시각)에는 걸지 않음 · 휴대폰 번호는 화면이 '가게·회사 번호'로 확인한 것만(biz)
 *           · 같은 번호 하루 3번까지 · 상대가 "AI 전화 받지 않겠다"고 하면 그 번호는 1년 동안 다시 걸지 않음(KV optout)
 *           · 주민번호·카드·계좌·비밀번호·인증번호·주소·연락처는 말하지 않음 · 본인확인을 요구하면 사람에게 넘김
 *   · 카카오 장소 이름은 AI(OpenAI)에 넣지 않는다 (카카오 운영정책) — 전화번호는 Twilio 로 거는 데만 쓴다
 *   · 예전 화면이 보내는 booking 은 그대로 받는다 (kind=book)
 * v7.4 (2026-12-03): 📞 AI 전화 목소리 — 이름 없는 기본(ElevenLabs 남성)에서 한국어 Google 생성형 목소리로.
 *   기본은 여성(ko-KR-Chirp3-HD-Kore) + 밝고 상냥한 말투. coverfo.com/call/ 에서 고른 목소리·말투가 booking.voice · booking.style 로 온다.
 *   (Twilio 목소리 표의 ko-KR 성별 그대로: 여성 Kore·Aoede·Leda·Zephyr / 남성 Charon·Fenrir·Orus·Puck) · 전화통역 경로는 그대로.
 * v7.3 (2026-11-26): 📞 AI 예약 전화 — coverfo.com/call/ 에서 /api/ai/start 로 건다. 포도야(AI)가 가게와 직접 대화해 예약을 잡는다
 *   (번역 아님 · 한국 번호만 · 최대 5분 · 차감은 전화통역과 같은 CD_PHONE/분 · 기존 통역 경로는 그대로).
 *
 * v7.2 (2026-11-16): 포도랑 자체 지갑 — uid 자리에 'pl.' 로 시작하는 포도랑 로그인 키가 오면
 *   포도랑 워커(서비스 연결 PL → podolang 의 /api/link/wallet)에서 확인·차감한다. LINK_KEY 는 같은 값.
 * v7.1 (2026-10-31): coverfo 🌐 통역톡의 📞 전화통역도 이 서버로 건다.
 *   coverfo 에서 열면 uid 자리에 'cf.' 로 시작하는 coverfo 표(12시간)가 온다.
 *   그 표는 포도톡이 아니라 coverfo 지갑(coverfo.com/api/trans · link_balance / link_spend)에서 확인·차감한다.
 *   포도톡에서 여는 기존 전화통역은 그대로다 (포도톡 크레딧).
 * © 2026 BJ LEE. All Rights Reserved.  (BJ LEE 전용)
 *
 * v7.0 에서 바뀐 것
 *   이용권(KV)을 없애고 포도톡 크레딧 하나로 모았습니다.
 *   손님이 이용권도 사고 크레딧도 사야 해서 헷갈렸고, 남은 양을
 *   두 군데서 봐야 했습니다. 이제 포도톡 설정 → 크레딧 한 곳만 봅니다.
 *
 *   그리고 잔액만큼만 통화하도록 시간을 미리 재둡니다.
 *   예전에는 1분치만 있으면 몇 시간이든 걸 수 있어서, 100크레딧 가진
 *   사람이 30분을 통화하면 그대로 손해였습니다.
 *
 * 왜 이 구조인가
 *   Cloudflare 워커에서 OpenAI·Gemini 의 실시간 WebSocket 으로 나가면
 *   두 회사 모두 지역차단으로 막습니다 (403 / 1007).
 *   그래서 음성 처리를 Twilio 에 맡기고, 워커는 글자 번역만 합니다.
 *   글자 번역(HTTP)은 AI Gateway 로 이미 잘 나갑니다.
 *
 * 흐름
 *   상대(영어) → Twilio STT → prompt(글자) → 워커 → GPT 번역 → 내 폰 (자막 + 폰 음성합성)
 *   나(한국어) → 폰 음성인식 → 글자 → 워커 → GPT 번역 → Twilio TTS → 상대 (영어 음성)
 *
 *   워커가 다루는 건 전부 글자입니다. 오디오 변환이 하나도 없습니다.
 */

/* ===================== 설정 ===================== */

// 글자 번역은 게이트웨이 경유 (지역차단 우회가 확인된 경로)
const CF_ACCOUNT_ID = '8e3361d320715cc98e7b66cb3127ca76';
const CF_GATEWAY = 'podolang';
const OPENAI_HTTP = `https://gateway.ai.cloudflare.com/v1/${CF_ACCOUNT_ID}/${CF_GATEWAY}/openai`;
const TRANSLATE_MODEL = 'gpt-4o-mini';

const ALLOWED = [
  'https://podolang.kr',
  'https://www.podolang.kr',
  'https://podotalk.kr',
  'https://www.podotalk.kr',
  'https://byoungju-web.github.io',
  'http://localhost:8788',
  'https://coverfo.com',         // v7.3 coverfo 📞 AI 전화 걸기 (coverfo.com/call/)
  'https://www.coverfo.com'
];

/* v7.3 📞 AI 예약 전화 — 한 통화 최대 시간(분). 요금은 전화통역과 같은 CD_PHONE/분 */
const AI_MAX_MIN = 5;
/* v7.6 🎧 ARS·대기 대신 + 나 연결 · 🌏 외국어 전화 */
const AI_HOLD_SEC = 60;          // 대기(음악·안내 방송) 최대 1분 (이용자가 정함)
const AI_BRIDGE_CD = 8;          // 내 휴대폰과 상담원이 이어진 시간 1분 크레딧
const AI_BRIDGE_MAX_MIN = 30;    // 연결까지 포함한 한 통화 최대 분
/* v7.7 📩 다시 걸려 온 전화 · 👤 하루 한도 */
const CB_HOURS = 48;             // AI가 건 뒤 이 시간 안에 그 번호에서 걸려 오면 받는다
const CB_MAX_MIN = 5;            // 다시 걸려 온 전화 한 통 최대 분 (이용자 크레딧 안 씀)
const AI_USER_DAY = 20;          // 한 이용자가 하루에 걸 수 있는 AI 전화 수
/* v7.8 ⏰ 예약 전화 */
const SCHED_MAX_H = 11;          // 지금부터 몇 시간 안까지 예약 (coverfo 표 12시간)
const SCHED_MAX = 5;             // 한 사람 대기 중 예약 수
const AI_GREET_CB = {
  'ko-KR': '안녕하세요, coverfo AI 비서 포도야입니다. 손님 대신 전화드렸던 건으로 다시 연락 주셨네요. 손님께 전해 드릴 말씀을 남겨 주시면 그대로 전해 드릴게요.',
  'en-US': 'Hello, this is Podoya, coverfo\'s AI assistant. Thank you for calling back. The customer can\'t take the call right now, so please leave your message and I\'ll pass it on.',
  'ja-JP': 'お電話ありがとうございます。coverfoのAIアシスタント、ポドヤです。お客様は今お電話に出られませんので、ご伝言をお預かりします。',
  'zh-CN': '您好，我是coverfo的AI助理Podoya。谢谢您回电。客人现在不方便接听，请留下您的留言，我会转告。',
  'vi-VN': 'Xin chào, tôi là Podoya, trợ lý AI của coverfo. Cảm ơn bạn đã gọi lại. Khách hàng hiện không nghe máy được, xin vui lòng để lại lời nhắn, tôi sẽ chuyển lời.',
  'th-TH': 'สวัสดีค่ะ ดิฉันโพโดยา ผู้ช่วย AI ของ coverfo ขอบคุณที่โทรกลับค่ะ ตอนนี้ลูกค้ารับสายไม่ได้ กรุณาฝากข้อความไว้ ดิฉันจะส่งต่อให้ค่ะ'
};
const AI_INTL = {                // 나라번호 → 말 · 시각 · 크레딧/분 (Twilio 회선 + AI 대화 원가 기준)
  '84': { c: 'VN', lang: 'vi-VN', name: '베트남어', tz: ['Asia/Ho_Chi_Minh'], cd: 13 },
  '81': { c: 'JP', lang: 'ja-JP', name: '일본어', tz: ['Asia/Tokyo'], cd: 7, mob: /^\+81[789]0/, cdMob: 12 },
  '66': { c: 'TH', lang: 'th-TH', name: '태국어', tz: ['Asia/Bangkok'], cd: 8 },
  '1':  { c: 'US', lang: 'en-US', name: '영어', tz: ['America/New_York', 'America/Los_Angeles'], cd: 6 },
  /* v7.9 🌏 새 나라 — cd 없음 = Twilio 가격으로 계산 · 말: Twilio ConversationRelay 기본 지원 말(없으면 영어) */
  '44': { c: 'GB', lang: 'en-GB', name: '영어', tz: ['Europe/London'] },
  '353': { c: 'IE', lang: 'en-GB', name: '영어', tz: ['Europe/Dublin'] },
  '61': { c: 'AU', lang: 'en-AU', name: '영어', tz: ['Australia/Sydney', 'Australia/Perth'] },
  '64': { c: 'NZ', lang: 'en-AU', name: '영어', tz: ['Pacific/Auckland'] },
  '65': { c: 'SG', lang: 'en-GB', name: '영어', tz: ['Asia/Singapore'] },
  '91': { c: 'IN', lang: 'en-IN', name: '영어', tz: ['Asia/Kolkata'] },
  '27': { c: 'ZA', lang: 'en-GB', name: '영어', tz: ['Africa/Johannesburg'] },
  '63': { c: 'PH', lang: 'en-US', name: '영어', tz: ['Asia/Manila'] },
  '60': { c: 'MY', lang: 'en-GB', name: '영어', tz: ['Asia/Kuala_Lumpur'] },
  '62': { c: 'ID', lang: 'id-ID', name: '인도네시아어', tz: ['Asia/Jakarta'] },
  '49': { c: 'DE', lang: 'de-DE', name: '독일어', tz: ['Europe/Berlin'] },
  '43': { c: 'AT', lang: 'de-DE', name: '독일어', tz: ['Europe/Vienna'] },
  '41': { c: 'CH', lang: 'de-DE', name: '독일어', tz: ['Europe/Zurich'] },
  '33': { c: 'FR', lang: 'fr-FR', name: '프랑스어', tz: ['Europe/Paris'] },
  /* v8.6 4개 나라 */
  '352': { c: 'LU', lang: 'fr-FR', name: '프랑스어', tz: ['Europe/Luxembourg'] },
  '354': { c: 'IS', lang: 'en-GB', name: '영어', tz: ['Atlantic/Reykjavik'] },
  '372': { c: 'EE', lang: 'en-GB', name: '영어', tz: ['Europe/Tallinn'] },
  '356': { c: 'MT', lang: 'en-GB', name: '영어', tz: ['Europe/Malta'] },
  '32': { c: 'BE', lang: 'fr-FR', name: '프랑스어', tz: ['Europe/Brussels'] },
  '34': { c: 'ES', lang: 'es-ES', name: '스페인어', tz: ['Europe/Madrid'] },
  '52': { c: 'MX', lang: 'es-US', name: '스페인어', tz: ['America/Mexico_City'] },
  '57': { c: 'CO', lang: 'es-US', name: '스페인어', tz: ['America/Bogota'] },
  '54': { c: 'AR', lang: 'es-US', name: '스페인어', tz: ['America/Argentina/Buenos_Aires'] },
  '56': { c: 'CL', lang: 'es-US', name: '스페인어', tz: ['America/Santiago'] },
  '51': { c: 'PE', lang: 'es-US', name: '스페인어', tz: ['America/Lima'] },
  '39': { c: 'IT', lang: 'it-IT', name: '이탈리아어', tz: ['Europe/Rome'], keep0: true },
  '31': { c: 'NL', lang: 'nl-NL', name: '네덜란드어', tz: ['Europe/Amsterdam'] },
  '351': { c: 'PT', lang: 'pt-PT', name: '포르투갈어', tz: ['Europe/Lisbon'] },
  '55': { c: 'BR', lang: 'pt-BR', name: '포르투갈어', tz: ['America/Sao_Paulo'] },
  '48': { c: 'PL', lang: 'pl-PL', name: '폴란드어', tz: ['Europe/Warsaw'] },
  '46': { c: 'SE', lang: 'sv-SE', name: '스웨덴어', tz: ['Europe/Stockholm'] },
  '45': { c: 'DK', lang: 'da-DK', name: '덴마크어', tz: ['Europe/Copenhagen'] },
  '36': { c: 'HU', lang: 'hu-HU', name: '헝가리어', tz: ['Europe/Budapest'] },
  '359': { c: 'BG', lang: 'bg-BG', name: '불가리아어', tz: ['Europe/Sofia'] },
  '373': { c: 'MD', lang: 'ro-RO', name: '루마니아어', tz: ['Europe/Chisinau'] },
  '90': { c: 'TR', lang: 'tr-TR', name: '튀르키예어', tz: ['Europe/Istanbul'] },
  '7': { c: 'KZ', lang: 'ru-RU', name: '러시아어', tz: ['Asia/Almaty'], only: /^\+7[67]/ },
  '886': { c: 'TW', lang: 'zh-CN', name: '중국어', tz: ['Asia/Taipei'] },
  '853': { c: 'MO', lang: 'zh-CN', name: '중국어', tz: ['Asia/Macau'] },
  '852': { c: 'HK', lang: 'en-GB', name: '영어', tz: ['Asia/Hong_Kong'] },
  '47': { c: 'NO', lang: 'en-GB', name: '영어', tz: ['Europe/Oslo'] },
  '30': { c: 'GR', lang: 'en-GB', name: '영어', tz: ['Europe/Athens'] },
  '420': { c: 'CZ', lang: 'cs-CZ', name: '체코어', tz: ['Europe/Prague'] },
  '421': { c: 'SK', lang: 'en-GB', name: '영어', tz: ['Europe/Bratislava'] },
  '385': { c: 'HR', lang: 'en-GB', name: '영어', tz: ['Europe/Zagreb'] },
  '381': { c: 'RS', lang: 'en-GB', name: '영어', tz: ['Europe/Belgrade'] },
  '386': { c: 'SI', lang: 'en-GB', name: '영어', tz: ['Europe/Ljubljana'] },
  '387': { c: 'BA', lang: 'en-GB', name: '영어', tz: ['Europe/Sarajevo'] },
  '355': { c: 'AL', lang: 'en-GB', name: '영어', tz: ['Europe/Tirane'] },
  '389': { c: 'MK', lang: 'en-GB', name: '영어', tz: ['Europe/Skopje'] },
  '971': { c: 'AE', lang: 'en-GB', name: '영어', tz: ['Asia/Dubai'] },
  '966': { c: 'SA', lang: 'en-GB', name: '영어', tz: ['Asia/Riyadh'] },
  '20': { c: 'EG', lang: 'en-GB', name: '영어', tz: ['Africa/Cairo'] },
  '92': { c: 'PK', lang: 'en-GB', name: '영어', tz: ['Asia/Karachi'] },
  '880': { c: 'BD', lang: 'en-GB', name: '영어', tz: ['Asia/Dhaka'] },
  '94': { c: 'LK', lang: 'en-GB', name: '영어', tz: ['Asia/Colombo'] },
  '977': { c: 'NP', lang: 'en-GB', name: '영어', tz: ['Asia/Kathmandu'] },
  '855': { c: 'KH', lang: 'en-GB', name: '영어', tz: ['Asia/Phnom_Penh'] },
  '856': { c: 'LA', lang: 'en-GB', name: '영어', tz: ['Asia/Vientiane'] },
  '95': { c: 'MM', lang: 'en-GB', name: '영어', tz: ['Asia/Yangon'] },
  '976': { c: 'MN', lang: 'en-GB', name: '영어', tz: ['Asia/Ulaanbaatar'] },
  '998': { c: 'UZ', lang: 'en-GB', name: '영어', tz: ['Asia/Tashkent'] }
};
/* v8.4 해외 번호 AI 전화 끔 → v8.5 1차 33개 나라만 켬 (AI_ABROAD_OFF=true 로 다시 모두 끌 수 있음) */
const AI_ABROAD_OFF = false;
const AI_ON = ',JP,TW,SG,PH,AE,AU,NZ,MX,CO,';   // v8.7 9개 나라 (coverfo v820 — 로그인 가능한 나라만)   // v8.6 37개 나라 (+룩셈부르크·아이슬란드·에스토니아·몰타) · v8.5 33개 나라 (중국·핀란드는 표에서 뺌 · 미국·캐나다 +1 · 인도·미얀마는 아래 따로 막음)
const AI_ABROAD_MSG = '서비스 준비 중입니다. 직접 전화해 주세요.';   // v8.7 나라 이름·개수는 말하지 않음 (coverfo 화면과 같은 문구)
function abroadNo(to) { const ix = intlOf(to); if (!ix) return ''; return (AI_ABROAD_OFF || AI_ON.indexOf(',' + ix.c + ',') < 0) ? AI_ABROAD_MSG : ''; }   // v8.5
/* v8.3 */
const AI_NOCALL = { '+91': '인도(+91) 번호는 AI 전화를 하지 않아요 — 인도는 AI·자동 음성 전화를 현지 통신사에 미리 신고해야 해서요. 직접 전화해 주세요.', '+95': '미얀마(+95) 번호는 AI 전화를 하지 않아요 — 통신이 끊긴 지역이 많고 제재 관련 위험이 있어서요. 직접 전화해 주세요.' };   // v8.3
/* v8.8 🚫 제재 대상국 번호 — 통역톡 전화통역도 걸지 않음 (나라 이름은 말하지 않음) */
const SANCTION_CC = ['850', '98', '963', '53', '375', '58'];   // 북한 · 이란 · 시리아 · 쿠바 · 벨라루스 · 베네수엘라
const SANCTION_MSG = '이 번호로는 통역 전화를 걸 수 없어요.';
function sanctionNo(to) {
  const s = String(to || '');
  if (/^\+7(?![67])/.test(s)) return SANCTION_MSG;   // 러시아 +7 (카자흐스탄 +76·+77 은 걸림)
  for (const c of SANCTION_CC) if (s.startsWith('+' + c)) return SANCTION_MSG;
  return '';
}
function noCall(to) { for (const k in AI_NOCALL) if (to.startsWith(k)) return AI_NOCALL[k]; return ''; }
const AI_CC = Object.keys(AI_INTL).sort((a, b) => b.length - a.length);   // v7.9 긴 나라번호부터 (+852 가 +85… 보다 먼저)
const LT_OK = ['landline', 'fixedVoip', 'tollFree', 'uan', 'sharedCost'];   // v7.9 유선·대표번호만
const KRW_PER_USD = 1500, RATE_MARGIN = 1.5, WON_PER_CD = 99;
const AI_RATE_DAY = 40;
const AI_GREET_INTL = {
  'zh-CN': '您好，我是coverfo的AI助理Podoya，代表一位客人打电话来咨询。',
  'vi-VN': 'Xin chào, tôi là Podoya, trợ lý AI của coverfo, gọi thay cho một khách hàng.',
  'ja-JP': 'お忙しいところ失礼します。coverfoのAIアシスタント、ポドヤと申します。お客様の代わりにお電話しました。',
  'th-TH': 'สวัสดีค่ะ ดิฉันคือโพโดยา ผู้ช่วย AI ของ coverfo โทรมาแทนลูกค้าค่ะ',
  'en-US': 'Hello, this is Podoya, an AI assistant from coverfo, calling on behalf of a customer.',
  /* v7.9 */
  'en-GB': 'Hello, this is Podoya, an AI assistant from coverfo, calling on behalf of a customer.',
  'en-AU': 'Hello, this is Podoya, an AI assistant from coverfo, calling on behalf of a customer.',
  'en-IN': 'Hello, this is Podoya, an AI assistant from coverfo, calling on behalf of a customer.',
  'de-DE': 'Guten Tag, hier ist Podoya, eine KI-Assistentin von coverfo. Ich rufe im Auftrag eines Kunden an.',
  'fr-FR': 'Bonjour, ici Podoya, une assistante IA de coverfo. Je vous appelle de la part d\'un client.',
  'es-ES': 'Hola, soy Podoya, una asistente de IA de coverfo. Llamo en nombre de un cliente.',
  'es-US': 'Hola, soy Podoya, una asistente de IA de coverfo. Llamo en nombre de un cliente.',
  'it-IT': 'Buongiorno, sono Podoya, un\'assistente IA di coverfo. Chiamo per conto di un cliente.',
  'nl-NL': 'Goedendag, u spreekt met Podoya, een AI-assistent van coverfo. Ik bel namens een klant.',
  'pt-PT': 'Olá, fala a Podoya, uma assistente de IA da coverfo. Estou a ligar em nome de um cliente.',
  'pt-BR': 'Olá, aqui é a Podoya, uma assistente de IA da coverfo. Estou ligando em nome de um cliente.',
  'pl-PL': 'Dzień dobry, tu Podoya, asystentka AI firmy coverfo. Dzwonię w imieniu klienta.',
  'sv-SE': 'Hej, det här är Podoya, en AI-assistent från coverfo. Jag ringer för en kunds räkning.',
  'da-DK': 'Hej, det er Podoya, en AI-assistent fra coverfo. Jeg ringer på vegne af en kunde.',
  'fi-FI': 'Hei, täällä Podoya, coverfon tekoälyavustaja. Soitan asiakkaan puolesta.',
  'hu-HU': 'Jó napot, Podoya vagyok, a coverfo MI-asszisztense. Egy ügyfél nevében telefonálok.',
  'bg-BG': 'Здравейте, обажда се Podoya, AI асистент на coverfo, от името на клиент.',
  'ro-RO': 'Bună ziua, sunt Podoya, asistentul AI al coverfo. Vă sun în numele unui client.',
  'tr-TR': 'Merhaba, ben coverfo\'nun yapay zekâ asistanı Podoya. Bir müşteri adına arıyorum.',
  'id-ID': 'Halo, saya Podoya, asisten AI dari coverfo. Saya menelepon atas nama seorang pelanggan.',
  'ru-RU': 'Здравствуйте, это Podoya, ИИ-ассистент coverfo. Звоню от имени клиента.',
  'cs-CZ': 'Dobrý den, tady Podoya, AI asistentka společnosti coverfo. Volám jménem zákazníka.'
};
const AI_MAX_TURNS = 14;
const AI_MODEL = 'gpt-4o-mini';
/* v7.4 AI 전화 목소리 (Twilio ConversationRelay · ttsProvider Google · ko-KR 생성형) · 기본 여성 Kore */
const AI_VOICES = ['Kore', 'Aoede', 'Leda', 'Zephyr', 'Charon', 'Fenrir', 'Orus', 'Puck'];
const AI_VOICE_DEFAULT = 'Kore';
/* v7.4 AI 전화 말투 · 기본 밝고 상냥하게 */
const AI_STYLES = {
  bright: '말투: 밝고 상냥하게. 웃음이 느껴지는 따뜻한 존댓말로, 감사 인사를 잊지 않는다.',
  calm: '말투: 차분하고 정중하게. 또박또박 공손한 존댓말로 말한다.',
  brief: '말투: 짧고 또렷하게. 핵심만 간단히, 그래도 예의 바른 존댓말로 말한다.'
};
const AI_STYLE_DEFAULT = 'bright';
function aiVoiceAttr(v) { return 'ko-KR-Chirp3-HD-' + (AI_VOICES.includes(v) ? v : AI_VOICE_DEFAULT); }

// 언어 코드 → Twilio 가 쓰는 BCP-47 (STT/TTS 용)
const BCP = {
  KO:'ko-KR', EN:'en-US', JA:'ja-JP', ZH:'zh-CN', ES:'es-ES', PT:'pt-BR',
  FR:'fr-FR', DE:'de-DE', IT:'it-IT', RU:'ru-RU', HI:'hi-IN', ID:'id-ID',
  VI:'vi-VN', TH:'th-TH', AR:'ar-AE', NL:'nl-NL'
};
// 번역 지시문에 넣을 언어 이름 (영어로 써야 모델이 정확히 알아듣습니다)
const LNAME = {
  KO:'Korean', EN:'English', JA:'Japanese', ZH:'Chinese', ES:'Spanish',
  PT:'Portuguese', FR:'French', DE:'German', IT:'Italian', RU:'Russian',
  HI:'Hindi', ID:'Indonesian', VI:'Vietnamese', TH:'Thai', AR:'Arabic', NL:'Dutch'
};
const up = v => String(v || '').toUpperCase();
const bcp = v => BCP[up(v)] || 'en-US';
const lname = v => LNAME[up(v)] || up(v);

// 상대가 전화를 받으면 처음 들려줄 안내
const GREET = {
  EN: 'This is an interpreted call. Please speak normally and everything will be translated.',
  KO: '통역 전화입니다. 평소처럼 말씀하시면 통역됩니다.',
  JA: '通訳電話です。普通に話していただければ翻訳されます。',
  ZH: '这是翻译电话。请正常讲话，系统会为您翻译。',
  ES: 'Esta es una llamada con interpretacion. Hable normalmente y todo sera traducido.',
  VI: 'Day la cuoc goi co phien dich. Vui long noi binh thuong.',
  ID: 'Ini panggilan dengan penerjemah. Silakan bicara seperti biasa.',
  TH: 'This is an interpreted call. Please speak normally.'
};
const greet = v => GREET[up(v)] || GREET.EN;

/* ===================== 크레딧 (포도톡과 하나로) =====================
   예전에는 여기 KV 에 이용권 코드를 따로 두었습니다. 손님이 이용권도 사고
   크레딧도 사야 해서 헷갈렸고, 남은 양을 두 군데서 봐야 했습니다.
   이제 포도톡 크레딧 하나만 씁니다. 이 워커가 포도톡 서버에 물어보고 깎습니다.

   ⚠️ 검사는 반드시 워커에서 합니다.
      앱에서 막으면 코드를 고쳐서 그냥 통과합니다.
      API 키가 워커에만 있으니 문은 워커가 지켜야 합니다.

   워커 설정에 두 가지를 넣어야 합니다 (Settings → Variables and Secrets)
     TALK_API   (Text)   https://podotalk-api.hasin7jk.workers.dev
     LINK_KEY   (Secret) 포도톡 워커에 넣은 것과 똑같은 글자

   KV(LIC) 는 그대로 둡니다. 어느 통화가 누구 것인지 잠깐 적어두는 데 씁니다. */

/* 1:1 (포도톡 크레딧 = coverfo 크레딧, 1 = 99원) */
const CD_PHONE = 6;    // 전화통역 1분
const CD_TALK  = 0.1;  // 마주보고 통역 한 마디

const talkApi = env => String(env.TALK_API || 'https://podotalk-api.hasin7jk.workers.dev')
  .replace(/\/+$/, '');

/* 같은 계정의 워커를 workers.dev 주소로 부르면 Cloudflare 가 막습니다
   (error code 1042). 그래서 Service Binding(TALK) 으로 직접 부릅니다.
   대시보드에서 Bindings → Service 로 podotalk-api 를 TALK 이라는 이름에
   연결해 두어야 합니다. 연결이 없으면 예전처럼 주소로 부릅니다. */
async function talkFetch(env, path, init) {
  const req = new Request(talkApi(env) + path, init);
  if (env.TALK && typeof env.TALK.fetch === 'function') {
    return await env.TALK.fetch(req);
  }
  return await fetch(req);
}

const uidOk = v => /^[a-zA-Z0-9_-]{6,64}$/.test(v || '') || isCf(v) || isPl(v);

/* v7.2 포도랑 지갑 — 같은 계정 워커라 주소(workers.dev)로 부르면 막히므로(1042) 서비스 연결 PL 로 부른다 */
function isPl(v) { return /^pl\.[A-Za-z0-9_-]{30,80}$/.test(String(v || '')); }
async function plLink(env, body) {
  const req = new Request('https://podolang.hasin7jk.workers.dev/api/link/wallet', {
    method: 'POST',
    headers: { 'X-Link-Key': env.LINK_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const r = (env.PL && typeof env.PL.fetch === 'function') ? await env.PL.fetch(req) : await fetch(req);
  return await r.json();
}

/* v7.1 coverfo 지갑 — uid 가 'cf.' 로 시작하면 coverfo 가 만든 표. LINK_KEY 를 coverfo 의 PODO_LINK_KEY 와 같게 둔다 */
const COVERFO_API = 'https://coverfo.com/api/trans';
function isCf(v) { return /^cf\.[A-Za-z0-9_-]{10,600}\.[A-Za-z0-9_-]{20,100}$/.test(String(v || '')); }
async function cfLink(env, body) {
  const r = await fetch(COVERFO_API, {
    method: 'POST',
    headers: { 'X-Link-Key': env.LINK_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return await r.json();
}

/* 얼마나 남았는지 물어봅니다 */
async function cdBalance(env, uid) {
  if (!env.LINK_KEY) return { ok: false, reason: '서버 설정이 끝나지 않았습니다. (LINK_KEY)' };
  if (!uidOk(uid)) {
    return { ok: false, reason: '포도톡에서 열어주세요. 사용자 정보가 없습니다.' };
  }
  if (isPl(uid)) {
    try {
      const d = await plLink(env, { op: 'balance', t: uid });
      if (!d || !d.ok) return { ok: false, reason: (d && (d.reason || d.error)) || '포도랑 크레딧을 확인하지 못했습니다. 다시 로그인해 주세요.' };
      return { ok: true, balance: d.balance || 0, minutes: Math.floor((d.balance || 0) / CD_PHONE) };
    } catch (e) {
      return { ok: false, reason: '포도랑 크레딧 서버에 닿지 못했습니다: ' + ((e && e.message) || e) };
    }
  }
  if (isCf(uid)) {
    try {
      const d = await cfLink(env, { op: 'link_balance', t: uid });
      if (!d || !d.ok) return { ok: false, reason: (d && d.error) || 'coverfo 크레딧을 확인하지 못했습니다. coverfo 에서 통역톡을 다시 열어 주세요.' };
      return { ok: true, balance: d.balance || 0, minutes: Math.floor((d.balance || 0) / CD_PHONE) };
    } catch (e) {
      return { ok: false, reason: 'coverfo 크레딧 서버에 닿지 못했습니다: ' + ((e && e.message) || e) };
    }
  }
  try {
    const r = await talkFetch(env, `/link/credits?uid=${encodeURIComponent(uid)}`, {
      headers: { 'X-Link-Key': env.LINK_KEY }
    });
    const d = await r.json();
    if (!d || !d.ok) return { ok: false, reason: '크레딧을 확인하지 못했습니다.' };
    return { ok: true, balance: d.balance || 0, minutes: d.minutes || 0 };
  } catch (e) {
    return { ok: false, reason: '크레딧 서버에 닿지 못했습니다: ' + ((e && e.message) || e) };
  }
}

/* 실제로 깎습니다. 모자라면 남은 만큼만 깎고 얼마를 깎았는지 돌려줍니다. */
async function cdSpend(env, uid, amount, kind) {
  if (!env.LINK_KEY || !uid || !amount) return { ok: false, took: 0 };
  if (isPl(uid)) {
    try { return await plLink(env, { op: 'spend', t: uid, amount, kind: kind || 'phone' }); }
    catch (_) { return { ok: false, took: 0 }; }
  }
  if (isCf(uid)) {
    try { return await cfLink(env, { op: 'link_spend', t: uid, amount, kind: kind || 'podolang' }); }
    catch (_) { return { ok: false, took: 0 }; }
  }
  try {
    const r = await talkFetch(env, `/link/credits`, {
      method: 'POST',
      headers: { 'X-Link-Key': env.LINK_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ uid, amount, kind: kind || 'podolang' })
    });
    return await r.json();
  } catch (_) { return { ok: false, took: 0 }; }
}

/* 쓸 수 있는지 봅니다. needMinutes 를 주면 최소 1분치가 있는지까지 봅니다. */
async function cdCheck(env, uid, needMinutes) {
  const b = await cdBalance(env, uid);
  if (!b.ok) return { ok: false, reason: b.reason };
  if (needMinutes && b.balance < CD_PHONE) {
    return { ok: false, reason: (isPl(uid) ? '크레딧이 모자랍니다. 포도랑 마이 → 크레딧 충전에서 채워주세요.' : isCf(uid) ? '크레딧이 모자랍니다. coverfo 이용료 · 충전에서 채워주세요.' : '크레딧이 모자랍니다. 포도톡 설정 → 크레딧에서 채워주세요.'), balance: b.balance };
  }
  if (!needMinutes && b.balance <= 0) {
    return { ok: false, reason: (isPl(uid) ? '크레딧이 없습니다. 포도랑 마이 → 크레딧 충전에서 채워주세요.' : isCf(uid) ? '크레딧이 없습니다. coverfo 이용료 · 충전에서 채워주세요.' : '크레딧이 없습니다. 포도톡 설정 → 크레딧에서 채워주세요.'), balance: b.balance };
  }
  return { ok: true, balance: b.balance, minutes: b.minutes };
}

/* 앱에 보여줄 모양. 예전 licView 자리를 그대로 씁니다. */
function cdView(b) {
  return {
    plan: '크레딧',
    status: 'active',
    남은분: Math.floor((b.balance || 0) / CD_PHONE),
    남은크레딧: b.balance || 0
  };
}

/* 통화가 끝나면 쓴 시간만큼 깎습니다. Twilio 는 분 단위로 과금하니 올림합니다. */
async function cdDeductCall(env, callSid, seconds) {
  if (!env.LIC || !callSid) return;
  const uid = await env.LIC.get('call:' + callSid);
  if (!uid) return;
  const mins = Math.ceil(Math.max(0, seconds) / 60);
  const rate = +(await env.LIC.get('rate:' + callSid)) || CD_PHONE;   // v7.6 나라별 크레딧/분 (AI 전화)
  if (mins > 0) await cdSpend(env, uid, mins * rate, 'phone');
  await env.LIC.delete('call:' + callSid);
}

/* ===================== Worker ===================== */

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const H = cors(request);
    if (request.method === 'OPTIONS') return new Response(null, { headers: H });

    try {
      // 상태 확인
      if (url.pathname === '/api/rt/health') {
        return json({
          ok: true, app: 'podolang-relay', version: '7.1',
          mode: 'Twilio ConversationRelay — 음성은 Twilio, 번역만 워커',
          translateModel: TRANSLATE_MODEL,
          keys: {
            openai: !!env.OPENAI_API_KEY,
            twilio: !!(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_PHONE_NUMBER),
            durableObject: !!env.CALL,
            callStore: !!env.LIC,
            creditLink: !!(env.LINK_KEY && env.TALK_API),
            serviceBinding: !!env.TALK
          }
        }, 200, H);
      }

      /* 크레딧 연결 진단. 포도톡을 실제로 불러보고 받은 답을 그대로 보여줍니다. */
      if (url.pathname === '/api/link/test') {
        const uid = url.searchParams.get('uid') || 'test123456';
        const out = { talkApi: talkApi(env), hasKey: !!env.LINK_KEY,
                      serviceBinding: !!env.TALK, uid };
        try {
          const r = await talkFetch(env, `/link/credits?uid=${encodeURIComponent(uid)}`, {
            headers: { 'X-Link-Key': env.LINK_KEY || '' }
          });
          out.status = r.status;
          out.body = (await r.text()).slice(0, 400);
        } catch (e) {
          out.fetchError = (e && e.message) || String(e);
        }
        return json(out, 200, H);
      }

      // 번역만 따로 시험 (전화 없이) — 게이트웨이가 살아있는지 확인
      if (url.pathname === '/api/rt/testtranslate') {
        const text = url.searchParams.get('text') || '안녕하세요. 다음 주에 500개 보낼 수 있나요?';
        const from = url.searchParams.get('from') || 'ko';
        const to   = url.searchParams.get('to')   || 'en';
        try {
          const t0 = Date.now();
          let first = 0;
          const out = await translateStream(env, text, from, to, () => { if (!first) first = Date.now() - t0; });
          return json({
            ok: true, 원문: text, 번역: out,
            첫조각까지ms: first,          // 상대가 소리를 듣기 시작하는 시점
            전체완료ms: Date.now() - t0
          }, 200, H);
        } catch (e) {
          return json({ ok: false, error: e.message }, 200, H);
        }
      }

      // ---- 크레딧 확인 (앱이 남은 시간을 보여줄 때 씁니다) ----
      //  발급·충전은 포도톡에서 합니다. 여기서는 보기만 합니다.
      if (url.pathname === '/api/lic/check' && request.method === 'POST') {
        const b = await request.json();
        const r = await cdCheck(env, b.uid || '', false);
        return json(r.ok
          ? { ok: true, ...cdView(r) }
          : { ok: false, reason: r.reason }, 200, H);
      }

      // ---- 녹음 조각을 글자로 (Whisper) ----
      //  앱이 안드로이드 음성인식을 쓰지 않고 녹음해서 보냅니다.
      //  그 소리를 켜고 끌 때마다 딸깍 소리가 나서 이 길로 왔습니다.
      //  Whisper 는 게이트웨이 경유라 지역차단을 통과합니다 (확인된 경로).
      if (url.pathname === '/api/stt' && request.method === 'POST') {
        if (!env.OPENAI_API_KEY) return json({ error: 'OpenAI 키가 없습니다.' }, 400, H);
        const fd = await request.formData();
        const audio = fd.get('audio');
        const lang = String(fd.get('lang') || 'ko').toLowerCase();

        // 크레딧이 있어야 씁니다. 없으면 남의 Whisper 가 됩니다.
        const sUid = String(fd.get('uid') || '');
        const lic = await cdCheck(env, sUid, false);
        if (!lic.ok) return json({ error: lic.reason, needCredit: true }, 402, H);

        if (!audio || typeof audio.arrayBuffer !== 'function') {
          return json({ error: '음성이 오지 않았습니다.' }, 400, H);
        }

        // 먼저 깎고 부릅니다. 부르고 나서 깎으면 실패한 요청으로 얼마든지 뽑아갑니다.
        await cdSpend(env, sUid, CD_TALK, 'talk');

        const form = new FormData();
        form.append('file', audio, 'voice.webm');
        form.append('model', 'whisper-1');
        if (lang && lang !== 'auto') form.append('language', lang);
        form.append('temperature', '0');

        const r = await fetch(`${OPENAI_HTTP}/audio/transcriptions`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}` },
          body: form
        });
        const raw = await r.text();
        let d;
        try { d = JSON.parse(raw); }
        catch (_) { return json({ error: '음성 인식 응답을 읽지 못했습니다: ' + raw.slice(0, 200) }, 400, H); }
        if (d.error) return json({ error: d.error.message || '음성 인식 실패' }, 400, H);
        return json({ ok: true, text: dedupeRepeat(String(d.text || '')) }, 200, H);
      }

      // ---- 화면 글씨 묶음 번역 ----
      //  앱의 긴 안내문을 한 번에 옮깁니다.
      //  한 번 옮긴 것은 KV 에 넣어두고 다음부터는 그대로 꺼내 씁니다.
      //  크레딧이 없어도 씁니다. 화면 글씨는 누구나 읽어야 하니까요.
      if (url.pathname === '/api/ui/translate' && request.method === 'POST') {
        if (!env.OPENAI_API_KEY) return json({ error: 'OpenAI 키가 없습니다.' }, 400, H);
        const b = await request.json();
        const to = up(b.to || 'EN');
        const items = Array.isArray(b.items) ? b.items.slice(0, 60) : [];
        if (!items.length) return json({ ok: true, texts: {} }, 200, H);
        if (to === 'KO') return json({ ok: true, texts: {} }, 200, H);

        const ver = String(b.ver || '1');
        const cacheKey = `ui:${to}:${ver}`;
        if (env.LIC) {
          const hit = await env.LIC.get(cacheKey, 'json');
          if (hit) return json({ ok: true, cached: true, texts: hit }, 200, H);
        }

        // 줄마다 번호를 붙여 보내고 같은 번호로 돌려받습니다
        const numbered = items.map((x, i) => `${i + 1}. ${String(x.ko || '').replace(/\n/g, ' ⏎ ')}`).join('\n');
        const sys = [
          `Translate each numbered line from Korean into ${lname(to)}.`,
          `These are user-interface strings for a live interpreting app used by small business owners.`,
          `Keep the same numbering and the same number of lines. One line per number.`,
          `Keep HTML tags such as <b> and <br> exactly where they are.`,
          `Keep the symbol ⏎ exactly where it is — it marks a line break.`,
          `Keep product names, phone numbers and codes unchanged.`,
          `Sound natural and plain, the way an app really speaks to its user. Do not translate word for word.`,
          `Output only the numbered lines, nothing else.`
        ].join(' ');

        const res = await fetch(`${OPENAI_HTTP}/chat/completions`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: TRANSLATE_MODEL, temperature: 0.2, max_tokens: 4000,
            messages: [{ role: 'system', content: sys }, { role: 'user', content: numbered }]
          })
        });
        const raw = await res.text();
        let d;
        try { d = JSON.parse(raw); } catch (_) { return json({ error: '번역 응답을 읽지 못했습니다.' }, 400, H); }
        if (d.error) return json({ error: d.error.message || '번역 실패' }, 400, H);
        const out = (d.choices?.[0]?.message?.content || '').trim();

        const map = {};
        for (const line of out.split(/\n+/)) {
          const m = /^\s*(\d+)[.)]\s*(.+)$/.exec(line);
          if (!m) continue;
          const idx = parseInt(m[1], 10) - 1;
          if (items[idx]) map[items[idx].k] = m[2].trim().replace(/ ?⏎ ?/g, '\n');
        }
        // 빠진 줄은 원문 그대로 둡니다
        for (const it of items) if (!map[it.k]) map[it.k] = it.ko;

        if (env.LIC) {
          try { await env.LIC.put(cacheKey, JSON.stringify(map), { expirationTtl: 60 * 60 * 24 * 180 }); } catch (_) {}
        }
        return json({ ok: true, texts: map }, 200, H);
      }

      // 1. 통화 시작
      if (url.pathname === '/api/rt/start' && request.method === 'POST') {
        if (!env.CALL) return json({ error: 'Durable Object(CALL)가 연결되지 않았습니다.' }, 400, H);
        if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_PHONE_NUMBER) {
          return json({ error: 'Twilio 설정이 없습니다.' }, 400, H);
        }
        const body = await request.json();
        const { to, myLang, peerLang } = body;
        if (!/^\+\d{8,15}$/.test(to || '')) {
          return json({ error: '전화번호는 +82… 처럼 국가번호부터 넣어주세요.' }, 400, H);
        }
        if (sanctionNo(to)) return json({ error: sanctionNo(to) }, 400, H);   // v8.8 제재 대상국 (크레딧 확인·전화 걸기 전에 멈춤)

        // ⚠️ 여기가 문입니다. 크레딧이 없으면 전화가 나가지 않습니다.
        const cUid = String(body.uid || '');
        const lic = await cdCheck(env, cUid, true);
        if (!lic.ok) {
          return json({ error: lic.reason, needCredit: true }, 402, H);
        }

        // 잔액만큼만 통화할 수 있게 시간을 미리 재둡니다.
        // 이게 없으면 100크레딧 가진 사람이 한 시간을 걸어 마이너스가 납니다.
        const maxMin = Math.max(1, Math.floor(lic.balance / CD_PHONE));

        const me = up(myLang || 'KO'), peer = up(peerLang || 'EN');

        const room = crypto.randomUUID().slice(0, 12);
        const stub = env.CALL.get(env.CALL.idFromName(room));
        await stub.fetch(new Request('https://do/config', {
          method: 'POST',
          body: JSON.stringify({ room, me, peer, glossary: body.glossary, tone: body.tone })
        }));

        const auth = btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`);
        const form = new URLSearchParams();
        form.append('To', to);
        form.append('From', env.TWILIO_PHONE_NUMBER);
        form.append('Url', `${url.origin}/twiml/relay/${room}/${peer}`);
        form.append('StatusCallback', `${url.origin}/api/rt/status?room=${room}`);
        form.append('StatusCallbackEvent', 'initiated');
        form.append('StatusCallbackEvent', 'ringing');
        form.append('StatusCallbackEvent', 'answered');
        form.append('StatusCallbackEvent', 'completed');
        form.append('Timeout', '25');
        form.append('TimeLimit', String(maxMin * 60));   // 잔액이 다하면 저절로 끊깁니다

        const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Calls.json`, {
          method: 'POST',
          headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: form
        });
        const d = await res.json();
        if (d.code) return json({ error: d.message }, 400, H);

        await stub.fetch(new Request('https://do/callsid', {
          method: 'POST', body: JSON.stringify({ callSid: d.sid })
        }));
        // 통화가 끝날 때 누구에게서 깎을지 적어둡니다 (12시간 뒤 자동 삭제)
        try{ await env.LIC.put('call:' + d.sid, cUid, { expirationTtl: 43200 }); }catch(_){}

        return json({
          ok: true, room, callSid: d.sid,
          크레딧: cdView(lic),
          최대통화분: maxMin,
          wsUrl: `${url.origin.replace(/^http/, 'ws')}/rt/app?room=${room}`,
          message: `${to} 로 거는 중입니다.`
        }, 200, H);
      }

      // v7.3 📞 AI 예약 전화 시작 — coverfo.com/call/ 에서 부른다 (uid = coverfo 표 'cf.…')
      //   포도야(AI)가 가게와 직접 대화해 예약을 잡는다. 사람은 폰 화면에서 자막만 본다.
      //   한국 번호만 · 최대 AI_MAX_MIN 분 · 통화 시간만큼 CD_PHONE/분 차감 (전화통역과 같은 차감 길)
      if (url.pathname === '/api/ai/start' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        return aiStart(env, body, url.origin, H, null);   // v7.8 ⏰ 예약 전화도 같은 길로

      }

      // v7.3 AI 예약 전화 TwiML — 가게가 받으면 포도야가 먼저 AI 임을 밝히고 예약을 묻는다
      if (url.pathname.startsWith('/twiml/ai/')) {
        const room = url.pathname.split('/').filter(Boolean)[2] || '';
        let greeting = '안녕하세요, 저는 AI 비서 포도야입니다. 예약 문의드리려고 전화드렸어요.';
        let voice = AI_VOICE_DEFAULT;   // v7.4
        let lang = 'ko-KR';             // v7.6
        if (room && env.CALL) {
          try {
            const stub = env.CALL.get(env.CALL.idFromName(room));
            await stub.fetch(new Request('https://do/bump', { method: 'POST' }));
            const g = await (await stub.fetch(new Request('https://do/aigreet'))).json();
            if (g && typeof g.text === 'string') greeting = g.text;   // v7.6 상담원 연결(ARS)일 때는 빈 인사 — 먼저 듣는다
            if (g && g.voice) voice = g.voice;
            if (g && g.lang) lang = g.lang;
          } catch (_) {}
        }
        const ws = `${url.origin.replace(/^http/, 'ws')}/rt/relay/${room}`;
        const after = `${url.origin}/twiml/ai-after/${room}`;   // v7.6 대화가 끝나면 → 끊기 또는 나 연결
        if (lang !== 'ko-KR') {   // v7.6 🌏 외국어: 그 말의 Twilio 기본 목소리·음성인식
          return xml(`<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect action="${escXml(after)}">
    <ConversationRelay url="${escXml(ws)}"
      language="${escXml(lang)}"
      welcomeGreeting="${escXml(greeting)}"
      interruptible="speech"
      reportInputDuringAgentSpeech="none" />
  </Connect>
</Response>`);
        }
        return xml(`<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect action="${escXml(after)}">
    <ConversationRelay url="${escXml(ws)}"
      language="ko-KR"
      transcriptionProvider="Deepgram"
      ttsProvider="Google"
      voice="${escXml(aiVoiceAttr(voice))}"${greeting ? `
      welcomeGreeting="${escXml(greeting)}"` : ''}
      interruptible="speech"
      reportInputDuringAgentSpeech="none" />
  </Connect>
</Response>`);
      }

      // v7.6 AI 전화 대화가 끝난 뒤 — 상담원 연결이면 내 휴대폰으로 <Dial>, 아니면 끊기
      if (url.pathname.startsWith('/twiml/ai-after/')) {
        const room = url.pathname.split('/').filter(Boolean)[2] || '';
        let a = {};
        if (room && env.CALL) {
          try { a = await (await env.CALL.get(env.CALL.idFromName(room)).fetch(new Request('https://do/after'))).json(); } catch (_) {}
        }
        if (!a.me) return xml('<?xml version="1.0" encoding="UTF-8"?><Response><Hangup/></Response>');
        const left = Math.max(60, Math.min(AI_BRIDGE_MAX_MIN * 60, (a.max || AI_BRIDGE_MAX_MIN) * 60 - (a.used || 0)));
        return xml(`<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Dial callerId="${escXml(env.TWILIO_PHONE_NUMBER)}" timeout="25" timeLimit="${left}" action="${escXml(url.origin + '/api/ai/dialed?room=' + room)}">
    <Number url="${escXml(url.origin + '/twiml/ai-whisper')}">${escXml(a.me)}</Number>
  </Dial>
</Response>`);
      }
      // v7.6 내 휴대폰이 받으면 연결 전에 한마디 (상담원에게는 안 들림)
      if (url.pathname === '/twiml/ai-whisper') {
        return xml(`<?xml version="1.0" encoding="UTF-8"?><Response><Say language="ko-KR" voice="Polly.Seoyeon">coverfo 포도야입니다. 고객센터 상담원과 바로 연결해 드릴게요.</Say></Response>`);
      }
      // v7.6 연결이 끝나면 — 연결된 시간만큼 2크레딧/분 더 (전체 통화 6 + 2 = 8) · 내가 안 받았으면 상담원에게 사과하고 끊기
      if (url.pathname === '/api/ai/dialed' && request.method === 'POST') {
        let st = '', dur = 0, sid = '';
        try { const fd = await request.formData(); st = String(fd.get('DialCallStatus') || ''); dur = parseInt(String(fd.get('DialCallDuration') || '0'), 10) || 0; sid = String(fd.get('CallSid') || ''); } catch (_) {}
        if (dur > 0 && sid && env.LIC) {
          try {
            const uid = await env.LIC.get('call:' + sid), extra = Math.ceil(dur / 60) * (AI_BRIDGE_CD - CD_PHONE);
            if (uid && extra > 0) await cdSpend(env, uid, extra, 'phone');
          } catch (_) {}
        }
        if (st !== 'completed') return xml('<?xml version="1.0" encoding="UTF-8"?><Response><Say language="ko-KR" voice="Polly.Seoyeon">죄송합니다. 손님이 지금 전화를 받지 못하셔서, 손님께서 직접 다시 연락드리겠습니다. 감사합니다.</Say><Hangup/></Response>');
        return xml('<?xml version="1.0" encoding="UTF-8"?><Response><Hangup/></Response>');
      }

      // v7.7 📩 Twilio 번호로 걸려 온 전화 — AI가 48시간 안에 건 번호면 내 휴대폰 연결 또는 포도야가 전할 말 받기
      if (url.pathname === '/twiml/in') {
        let from = '';
        try { const fd = await request.formData(); from = String(fd.get('From') || ''); } catch (_) {}
        let cb = null;
        try { cb = JSON.parse((env.LIC && from ? await env.LIC.get('cb:' + from) : '') || 'null'); } catch (_) {}
        if (!cb || !cb.uk || !env.CALL) {
          return xml('<?xml version="1.0" encoding="UTF-8"?><Response><Say language="ko-KR" voice="Polly.Seoyeon">coverfo AI 전화 번호입니다. 이 번호로 걸려 온 전화는 받지 않아요. 감사합니다.</Say><Hangup/></Response>');
        }
        const lang = AI_GREET_CB[cb.lang] ? cb.lang : (cb.lang && cb.lang !== 'ko-KR' ? 'en-US' : 'ko-KR');   // v7.9 새 나라는 영어
        const room = 'cb' + crypto.randomUUID().replace(/-/g, '').slice(0, 10);
        const stub = env.CALL.get(env.CALL.idFromName(room));
        const name = { 'ko-KR': '한국어', 'en-US': '영어', 'ja-JP': '일본어', 'zh-CN': '중국어', 'vi-VN': '베트남어', 'th-TH': '태국어' }[lang];
        await stub.fetch(new Request('https://do/config', { method: 'POST', body: JSON.stringify({
          room, me: 'KO', peer: 'KO', mode: 'ai', to: from, uk: cb.uk, maxMin: CB_MAX_MIN,
          booking: { kind: 'cb', ckind: cb.kind || '', label: cb.label || '', lang, langName: name, voice: AI_VOICE_DEFAULT, style: AI_STYLE_DEFAULT, questions: [] },
          cb: { from, label: cb.label || '', kind: cb.kind || '' }
        }) }));
        const kh = new Date(Date.now() + 9 * 3600e3).getUTCHours();
        const me = lang === 'ko-KR' && kh >= 8 && kh < 21 ? (await env.LIC.get('me:' + cb.uk)) || '' : '';
        if (me && me !== from) {
          return xml(`<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say language="ko-KR" voice="Polly.Seoyeon">coverfo AI 비서 포도야입니다. 잠시만 기다려 주세요, 손님께 연결해 드릴게요.</Say>
  <Dial callerId="${escXml(env.TWILIO_PHONE_NUMBER)}" timeout="20" timeLimit="${CB_MAX_MIN * 60}" action="${escXml(url.origin + '/twiml/in-after/' + room)}">
    <Number url="${escXml(url.origin + '/twiml/cb-whisper')}">${escXml(me)}</Number>
  </Dial>
</Response>`);
        }
        return xml(`<?xml version="1.0" encoding="UTF-8"?><Response><Redirect method="POST">${escXml(url.origin + '/twiml/ai/' + room)}</Redirect></Response>`);
      }
      if (url.pathname === '/twiml/cb-whisper') {
        return xml(`<?xml version="1.0" encoding="UTF-8"?><Response><Say language="ko-KR" voice="Polly.Seoyeon">coverfo 포도야입니다. 아까 AI가 전화한 곳에서 다시 전화가 왔어요. 연결해 드릴게요.</Say></Response>`);
      }
      if (url.pathname.startsWith('/twiml/in-after/')) {
        const room = url.pathname.split('/').filter(Boolean)[2] || '';
        let st = '';
        try { const fd = await request.formData(); st = String(fd.get('DialCallStatus') || ''); } catch (_) {}
        if (st === 'completed') {
          try { await env.CALL.get(env.CALL.idFromName(room)).fetch(new Request('https://do/cbsave', { method: 'POST', body: JSON.stringify({ connected: true }) })); } catch (_) {}
          return xml('<?xml version="1.0" encoding="UTF-8"?><Response><Hangup/></Response>');
        }
        return xml(`<?xml version="1.0" encoding="UTF-8"?><Response><Redirect method="POST">${escXml(url.origin + '/twiml/ai/' + room)}</Redirect></Response>`);
      }
      // v7.9 🌏 통화 전 요금·말·걸 수 있는지 (외국 번호)
      if (url.pathname === '/api/ai/rate' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const uk = ukOf(String(body.uid || ''));
        if (!uk) return json({ error: 'coverfo 로그인이 필요해요.' }, 400, H);
        const to = intlPhone(body.to);
        if (!to) return json({ ok: false, error: '등록된 나라의 번호가 아니거나 자리 수가 맞지 않아요.' }, 200, H);
        if (noCall(to)) return json({ ok: false, to, error: noCall(to) }, 200, H);   // v8.3
        if (to.startsWith('+1')) return json({ ok: false, to, error: '미국·캐나다(+1) 번호는 AI 전화를 하지 않아요 — AI 음성 전화에 상대 동의가 필요한 나라라서요. 직접 전화해 주세요.' }, 200, H);   // v8.2
        if (abroadNo(to)) return json({ ok: false, to, error: abroadNo(to) }, 200, H);   // v8.5 33개 → v8.6 37개 → v8.7 9개 나라만
        const ix = intlOf(to);
        if (env.LIC) {
          const dk = 'airate:' + uk + ':' + new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), n = +(await env.LIC.get(dk)) || 0;
          if (n >= AI_RATE_DAY && !(await env.LIC.get('lt:' + to))) return json({ ok: false, error: '오늘 확인 횟수를 다 썼어요. 내일 다시 해 주세요.' }, 200, H);
          await env.LIC.put(dk, String(n + 1), { expirationTtl: 172800 });
        }
        const lt = await lineCheck(env, to);
        if (!lt.ok) return json({ ok: false, to, country: ix.c, lang: ix.name, line: lt.type, notLandline: true, error: lineMsg(lt) }, 200, H);
        const rate = await rateFor(env, to, ix);
        if (!rate) return json({ ok: false, to, country: ix.c, error: '요금을 확인하지 못했어요. 잠시 뒤 다시 해 주세요.' }, 200, H);
        return json({ ok: true, to, country: ix.c, lang: ix.name, line: lt.type, rate }, 200, H);
      }
      // v7.8 ⏰ 예약 전화 — 추가·목록·취소 (내 것만)
      if (url.pathname === '/api/ai/schedule' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const uid = String(body.uid || ''), uk = ukOf(uid);
        if (!uk || !env.CALL) return json({ error: 'coverfo 로그인이 필요해요.' }, 400, H);
        const b = await cdBalance(env, uid);
        if (!b.ok) return json({ error: b.reason || '로그인을 확인하지 못했어요.' }, 401, H);
        const stub = env.CALL.get(env.CALL.idFromName('sched:' + uk));
        if (body.op === 'list' || body.op === 'del') {
          const r = await stub.fetch(new Request('https://do/sched/' + body.op, { method: 'POST', body: JSON.stringify({ id: String(body.id || '') }) }));
          return json(await r.json(), 200, H);
        }
        if (body.op === 'add') {
          return json({ error: '나중에 걸기는 끝났어요. 통화는 화면에서 [📞 포도야에게 전화 맡기기]를 누를 때만 걸려요.' }, 400, H);   // v8.1
          const at = +body.at || 0, now = Date.now();
          if (at < now + 110e3) return json({ error: '2분 뒤부터 예약할 수 있어요.' }, 400, H);
          if (at > now + SCHED_MAX_H * 3600e3) return json({ error: `지금부터 ${SCHED_MAX_H}시간 안까지만 예약할 수 있어요.` }, 400, H);
          const c = body.call || {};
          if (c.cmp) return json({ error: '여러 곳 비교 전화는 예약할 수 없어요 (한 곳씩 결과를 보고 정해야 해서요).' }, 400, H);
          const to = krPhone(c.to) || intlPhone(c.to);
          if (!to) return json({ error: '번호가 올바르지 않아요.' }, 400, H);
          const ix = intlOf(to), when = new Date(at);
          if (ix) { const lt = await lineCheck(env, to); if (!lt.ok) return json({ error: lineMsg(lt), notLandline: true }, 400, H); }   // v7.9
          const hourAt = (z) => { try { return parseInt(new Intl.DateTimeFormat('en-US', { timeZone: z, hour: 'numeric', hourCycle: 'h23' }).format(when), 10); } catch (_) { return 12; } };
          const zs = ix ? ix.tz : ['Asia/Seoul'];
          if (zs.some((z) => { const h = hourAt(z); return h >= 21 || h < 8; })) return json({ error: ix ? '그 시간은 그 나라 밤 9시~아침 8시라 걸 수 없어요.' : '밤 9시~아침 8시로는 예약할 수 없어요. 아침 8시 이후로 골라 주세요.' }, 400, H);
          const call = Object.assign({}, c, { uid, to });
          const r = await stub.fetch(new Request('https://do/sched/add', { method: 'POST', body: JSON.stringify({ at, uk, origin: url.origin, call, label: String(c.label || '').slice(0, 30), kind: (c.task && c.task.kind) || 'book' }) }));
          return json(await r.json(), 200, H);
        }
        return json({ error: 'op 가 올바르지 않아요.' }, 400, H);
      }

      // v7.7 📩 다시 걸려 온 전화 목록 (내 것만)
      if (url.pathname === '/api/ai/inbox' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const uid = String(body.uid || ''), uk = ukOf(uid);
        if (!uk || !env.LIC) return json({ error: 'coverfo 로그인이 필요해요.' }, 400, H);
        const b = await cdBalance(env, uid);
        if (!b.ok) return json({ error: b.reason || '로그인을 확인하지 못했어요.' }, 401, H);
        const pre = 'ib:' + uk + ':';
        if (body.op === 'del') { const id = String(body.id || '').replace(/\D/g, ''); if (id) await env.LIC.delete(pre + id); return json({ ok: true }, 200, H); }
        if (body.op === 'list') {
          const L = await env.LIC.list({ prefix: pre });
          const items = [];
          for (const k of L.keys.slice(-30)) { try { const v = JSON.parse((await env.LIC.get(k.name)) || 'null'); if (v) items.push(Object.assign({ id: k.name.slice(pre.length) }, v)); } catch (_) {} }
          items.sort((a, c) => (c.id > a.id ? 1 : -1));
          return json({ ok: true, items }, 200, H);
        }
        return json({ error: 'op 가 올바르지 않아요.' }, 400, H);
      }

      // v7.6 🚫 다시 걸지 않는 번호 — 내 목록 · 풀기 (거절을 받은 그 이용자만, 번호 주인이 다시 받겠다고 한 경우)
      if (url.pathname === '/api/ai/optout' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const uid = String(body.uid || ''), uk = ukOf(uid);
        if (!uk || !env.LIC) return json({ error: 'coverfo 로그인이 필요해요.' }, 400, H);
        const b = await cdBalance(env, uid);
        if (!b.ok) return json({ error: b.reason || '로그인을 확인하지 못했어요.' }, 401, H);
        if (body.op === 'list') {
          const L = await env.LIC.list({ prefix: 'oo:' + uk + ':' });
          const items = [];
          for (const k of L.keys.slice(0, 50)) {
            const to = k.name.slice(('oo:' + uk + ':').length);
            let v = {}; try { v = JSON.parse((await env.LIC.get(k.name)) || '{}'); } catch (_) {}
            if (await env.LIC.get('optout:' + to)) items.push({ to, at: v.at || '', kind: v.kind || '' });
            else await env.LIC.delete(k.name);
          }
          return json({ ok: true, items }, 200, H);
        }
        if (body.op === 'clear') {
          const to = krPhone(body.to) || intlPhone(body.to);
          if (!to) return json({ error: '번호가 올바르지 않아요.' }, 400, H);
          if (body.agree !== true) return json({ error: '번호 주인이 AI 전화를 다시 받겠다고 했는지 확인해 주세요.' }, 400, H);
          const cur = await env.LIC.get('optout:' + to);
          if (cur) {
            let o = {}; try { o = JSON.parse(cur); } catch (_) {}
            if (o.u && o.u !== uk) return json({ error: '다른 이용자의 통화에서 거절한 번호라 풀 수 없어요.' }, 403, H);
            await env.LIC.delete('optout:' + to);
          }
          await env.LIC.delete('oo:' + uk + ':' + to);
          return json({ ok: true, to }, 200, H);
        }
        return json({ error: 'op 가 올바르지 않아요.' }, 400, H);
      }

      // v7.6 📱 내 휴대폰 번호 확인 — 포도야가 그 번호로 전화해 숫자 2자리를 불러 준다 (상담원 연결용)
      if (url.pathname === '/api/ai/me' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const uid = String(body.uid || ''), uk = ukOf(uid);
        if (!uk || !env.LIC) return json({ error: 'coverfo 로그인이 필요해요.' }, 400, H);
        const b = await cdBalance(env, uid);
        if (!b.ok) return json({ error: b.reason || '로그인을 확인하지 못했어요.' }, 401, H);
        if (body.op === 'get') return json({ ok: true, me: (await env.LIC.get('me:' + uk)) || '' }, 200, H);
        if (body.op === 'forget') { await env.LIC.delete('me:' + uk); return json({ ok: true }, 200, H); }
        if (body.op === 'call') {
          const me = krPhone(body.me);
          if (!/^\+8210\d{7,8}$/.test(me)) return json({ error: '010으로 시작하는 내 휴대폰 번호를 넣어 주세요.' }, 400, H);
          const dk = 'vfyn:' + uk + ':' + new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), n = +(await env.LIC.get(dk)) || 0;
          if (n >= 3) return json({ error: '번호 확인 전화는 하루 3번까지예요. 내일 다시 해 주세요.' }, 429, H);
          await env.LIC.put(dk, String(n + 1), { expirationTtl: 172800 });
          const code = String(10 + Math.floor(Math.random() * 90));
          await env.LIC.put('vfy:' + uk, JSON.stringify({ me, code, n: 0 }), { expirationTtl: 600 });
          const sp = code.split('').join(', ');
          const tw = `<Response><Pause length="1"/><Say language="ko-KR" voice="Polly.Seoyeon">coverfo 포도야 번호 확인 전화입니다. 확인 숫자는 ${sp} 입니다. 다시 한 번 말씀드릴게요. ${sp}.</Say></Response>`;
          const auth = btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`);
          const f = new URLSearchParams();
          f.append('To', me); f.append('From', env.TWILIO_PHONE_NUMBER); f.append('Twiml', tw); f.append('Timeout', '25'); f.append('TimeLimit', '60');
          const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Calls.json`, {
            method: 'POST', headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' }, body: f
          });
          const d = await r.json().catch(() => ({}));
          if (d.code || !d.sid) return json({ error: d.message || '확인 전화를 걸지 못했어요.' }, 400, H);
          return json({ ok: true }, 200, H);
        }
        if (body.op === 'check') {
          let v = {}; try { v = JSON.parse((await env.LIC.get('vfy:' + uk)) || '{}'); } catch (_) {}
          if (!v.code) return json({ error: '확인 전화를 다시 받아 주세요 (10분이 지났거나 아직 안 걸었어요).' }, 400, H);
          if (String(body.code || '').replace(/\D/g, '') !== v.code) {
            v.n = (v.n || 0) + 1;
            if (v.n >= 5) { await env.LIC.delete('vfy:' + uk); return json({ error: '5번 틀렸어요. 확인 전화를 다시 받아 주세요.' }, 400, H); }
            await env.LIC.put('vfy:' + uk, JSON.stringify(v), { expirationTtl: 600 });
            return json({ error: '숫자가 달라요. 전화에서 들은 숫자 2자리를 넣어 주세요.' }, 400, H);
          }
          await env.LIC.delete('vfy:' + uk);
          await env.LIC.put('me:' + uk, v.me, { expirationTtl: 31536000 });
          return json({ ok: true, me: v.me }, 200, H);
        }
        return json({ error: 'op 가 올바르지 않아요.' }, 400, H);
      }

      // 2. TwiML — Twilio 가 음성인식·음성합성을 대신합니다.
      //    ⚠️ url 속성에는 쿼리 문자열을 쓸 수 없습니다 (에러 31920).
      //       그래서 방번호와 언어를 경로에 넣습니다.
      if (url.pathname.startsWith('/twiml/relay/')) {
        const seg = url.pathname.split('/').filter(Boolean);   // twiml, relay, room, peer
        const room = seg[2] || '';
        const peer = up(seg[3] || 'EN');
        const ws = `${url.origin.replace(/^http/, 'ws')}/rt/relay/${room}`;

        if (room && env.CALL) {
          try {
            const stub = env.CALL.get(env.CALL.idFromName(room));
            await stub.fetch(new Request('https://do/bump', { method: 'POST' }));
          } catch (_) {}
        }

        return xml(`<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect>
    <ConversationRelay url="${escXml(ws)}"
      language="${escXml(bcp(peer))}"
      transcriptionProvider="Deepgram"
      ttsProvider="ElevenLabs"
      welcomeGreeting="${escXml(greet(peer))}"
      interruptible="speech"
      reportInputDuringAgentSpeech="none" />
  </Connect>
</Response>`);
      }

      // 3. WebSocket — 앱과 Twilio 양쪽
      if (url.pathname === '/rt/app' || url.pathname.startsWith('/rt/relay')) {
        if ((request.headers.get('Upgrade') || '').toLowerCase() !== 'websocket') {
          return new Response('WebSocket 연결이 필요합니다.', { status: 426 });
        }
        let room = url.searchParams.get('room') || '';
        if (!room && url.pathname.startsWith('/rt/relay/')) {
          room = decodeURIComponent(url.pathname.slice('/rt/relay/'.length));
        }
        if (!room) return new Response('room 없음', { status: 400 });
        const stub = env.CALL.get(env.CALL.idFromName(room));
        return stub.fetch(request);   // 원본 요청 그대로 넘겨야 업그레이드가 삽니다
      }

      // 4. 진단
      if (url.pathname === '/api/rt/debug') {
        const room = url.searchParams.get('room') || '';
        if (!room || !env.CALL) return json({ error: 'room 파라미터가 필요합니다.' }, 400, H);
        const stub = env.CALL.get(env.CALL.idFromName(room));
        const r = await stub.fetch(new Request('https://do/debug'));
        return new Response(await r.text(), { headers: { 'Content-Type': 'application/json', ...H } });
      }

      // 5. 통화 종료
      if (url.pathname === '/api/rt/end' && request.method === 'POST') {
        const { room } = await request.json();
        if (room && env.CALL) {
          const stub = env.CALL.get(env.CALL.idFromName(room));
          const info = await (await stub.fetch(new Request('https://do/info'))).json();
          if (info.callSid && env.TWILIO_ACCOUNT_SID) {
            try {
              const auth = btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`);
              /* v7.9 신호 가는 중(queued·ringing)이면 canceled, 통화 중이면 completed — 둘 다 보내서 어느 때든 끊김 */
              for (const st of ['canceled', 'completed']) {
                const f = new URLSearchParams(); f.append('Status', st);
                await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Calls/${info.callSid}.json`, {
                  method: 'POST',
                  headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
                  body: f
                }).catch(() => {});
              }
            } catch (_) {}
          }
          await stub.fetch(new Request('https://do/end', { method: 'POST' }));
        }
        return json({ ok: true }, 200, H);
      }

      // 6. 콜 상태
      if (url.pathname === '/api/rt/status' && request.method === 'POST') {
        const room = url.searchParams.get('room') || '';
        try {
          const fd = await request.formData();
          // 실제 통화 시간만큼 크레딧에서 깎습니다
          if (String(fd.get('CallStatus')) === 'completed') {
            await cdDeductCall(env, String(fd.get('CallSid') || ''),
                               parseInt(String(fd.get('CallDuration') || '0'), 10) || 0);
          }
          if (room && env.CALL) {
            const stub = env.CALL.get(env.CALL.idFromName(room));
            await stub.fetch(new Request('https://do/callstatus', {
              method: 'POST', body: JSON.stringify({ status: String(fd.get('CallStatus') || '') })
            }));
          }
        } catch (_) {}
        return new Response('OK');
      }

      return new Response('🍇 PodoLang Relay · v8.5 · © BJ LEE', { headers: H });

    } catch (e) {
      return json({ error: e.message || '처리 중 오류가 발생했습니다.' }, 500, H);
    }
  }
};

/* ===================== Durable Object ===================== */

export class CallSession {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.app = null;      // 내 폰
    this.relay = null;    // Twilio ConversationRelay
    this.me = 'KO';
    this.peer = 'EN';
    this.room = '';
    this.callSid = '';
    this.closed = false;
    this.glossary = '';        // 용어집 (앱 설정에서 옵니다)
    this.tone = 'normal';      // 말투
    this.mode = '';            // v7.3 'ai' = 📞 AI 예약 전화 (번역 대신 포도야가 직접 대화)
    this.booking = null; this.aiLog = []; this.aiTurns = 0; this.aiBusy = false; this.aiNext = ''; this.aiDone = null;
    this.hist = [];            // 최근 대화. 앞뒤 맥락을 주려고 들고 있습니다
    this.c = { twiml: 0, relayTry: 0, appTry: 0, prompts: 0, saysFromApp: 0,
               toRelay: 0, toApp: 0, lastErr: '', lastRelayEvent: '' };
    // 번역을 한 번에 하나씩만 돌립니다.
    // 두 개가 동시에 흐르면 조각이 뒤섞여 상대가 이상한 말을 듣게 됩니다.

  }

  async fetch(request) {
    const u = new URL(request.url);
    const p = u.pathname;

    if (p === '/config') {
      const b = await request.json();
      this.room = b.room || ''; this.me = up(b.me); this.peer = up(b.peer);
      this.glossary = String(b.glossary || '').slice(0, 4000);
      this.tone = ['formal','normal','casual'].includes(b.tone) ? b.tone : 'normal';
      if (b.mode === 'ai' && b.booking) { this.mode = 'ai'; this.to = String(b.to || ''); this.booking = b.booking; this.aiLog = []; this.aiTurns = 0; this.aiBusy = false; this.aiNext = ''; this.aiDone = null;
        this.cb = b.cb || null; this.cbSaved = false;   // v7.7 📩
        this.sched = !!b.sched; this.schedSaved = false; this.label = String(b.label || '');   // v7.8 ⏰
        this.uk = String(b.uk || ''); this.bridgeMe = String(b.bridgeMe || ''); this.maxMin = +b.maxMin || AI_MAX_MIN; this.t0 = Date.now(); this.holdT = null; this.holdOn = false; this.agent = false; }   // v7.6
      return json({ ok: true });
    }
    if (p === '/aigreet') return json({ ok: true, text: this.mode === 'ai' ? aiGreeting(this.booking) : '', voice: this.booking && this.booking.voice || AI_VOICE_DEFAULT, lang: this.booking && this.booking.lang || 'ko-KR' });
    /* v7.6 대화가 끝난 뒤: 상담원이 받았으면 내 휴대폰으로 연결 */
    /* v7.8 ⏰ 예약 전화 (이 DO 이름 = sched:<u>) — 저장소에 목록을 두고 알람으로 건다 */
    if (p === '/sched/add') {
      const q = await request.json().catch(() => ({}));
      const L = (await this.state.storage.get('items')) || [];
      if (L.length >= SCHED_MAX) return json({ error: `예약은 한 번에 ${SCHED_MAX}개까지예요.` });
      const it = { id: String(Date.now()), at: +q.at, uk: q.uk, origin: q.origin, call: q.call, label: q.label || '', kind: q.kind || 'book' };
      L.push(it); L.sort((a, c) => a.at - c.at);
      await this.state.storage.put('items', L);
      await this.state.storage.setAlarm(L[0].at);
      return json({ ok: true, id: it.id, at: it.at });
    }
    if (p === '/sched/list') {
      const L = (await this.state.storage.get('items')) || [];
      return json({ ok: true, items: L.map((x) => ({ id: x.id, at: x.at, label: x.label, kind: x.kind })) });
    }
    if (p === '/sched/del') {
      const q = await request.json().catch(() => ({}));
      const L = ((await this.state.storage.get('items')) || []).filter((x) => x.id !== String(q.id));
      await this.state.storage.put('items', L);
      if (L.length) await this.state.storage.setAlarm(L[0].at); else await this.state.storage.deleteAlarm();
      return json({ ok: true });
    }
    if (p === '/cbsave') { const q = await request.json().catch(() => ({})); await this.cbSave(!!q.connected); return json({ ok: true }); }   // v7.7
    if (p === '/after') return json({ me: this.agent && this.bridgeMe ? this.bridgeMe : '', max: this.maxMin, used: Math.round((Date.now() - (this.t0 || Date.now())) / 1000) });
    if (p === '/callsid') {
      this.callSid = (await request.json()).callSid || '';
      return json({ ok: true });
    }
    if (p === '/info') {
      return json({ ok: !this.closed, room: this.room, me: this.me, peer: this.peer, callSid: this.callSid });
    }
    if (p === '/bump') { this.c.twiml++; return json({ ok: true }); }
    if (p === '/debug') {
      return json({
        ok: !this.closed, room: this.room, me: this.me, peer: this.peer,
        appUp: !!this.app, relayUp: !!this.relay, callSid: this.callSid,
        말투: this.tone, 용어집줄수: this.glossary ? this.glossary.split(/\n+/).filter(Boolean).length : 0,
        기억한줄: this.hist.length, counters: this.c
      });
    }
    if (p === '/callstatus') {
      const st = String((await request.json()).status || '');
      const dead = {
        'busy':'상대가 통화 중입니다.', 'no-answer':'상대가 받지 않았습니다.',
        'failed':'전화를 연결하지 못했습니다. 번호를 확인해 주세요.',
        'canceled':'통화가 취소되었습니다.', 'completed':'통화가 끝났습니다.'
      };
      const alive = {
        'queued':'전화 거는 중…', 'initiated':'전화 거는 중…',
        'ringing':'상대 전화가 울리고 있습니다…', 'in-progress':'상대가 받았습니다.'
      };
      if (dead[st]) {
        const blocked = !this.relay && (st === 'completed' || st === 'no-answer' || st === 'busy');
        this.toApp({ type: 'callstatus', text: dead[st], ended: true, blocked, raw: st });
        this.shutdown(st);
      } else if (alive[st]) {
        this.toApp({ type: 'callstatus', text: alive[st], ended: false, raw: st });
      }
      return json({ ok: true });
    }
    if (p === '/end') { this.shutdown('요청'); return json({ ok: true }); }

    if (p === '/rt/app') { this.c.appTry++; return this.accept(request, 'app'); }
    if (p.startsWith('/rt/relay')) { this.c.relayTry++; return this.accept(request, 'relay'); }

    return new Response('not found', { status: 404 });
  }

  accept(request, side) {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();

    if (side === 'app') {
      this.app = server;
      server.addEventListener('message', e => this.onApp(e));
      server.addEventListener('close', () => { this.app = null; });
      this.toApp({ type: 'status', state: 'app-connected' });
      if (this.relay) this.toApp({ type: 'status', state: 'ready' });
    } else {
      this.relay = server;
      server.addEventListener('message', e => this.onRelay(e));
      server.addEventListener('close', () => { this.relay = null; this.shutdown('통화 종료'); });
      this.toApp({ type: 'status', state: 'phone-connected' });
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  /* ---------- Twilio → 우리 ---------- */
  async onRelay(ev) {
    let d;
    try { d = JSON.parse(await asText(ev.data)); } catch (_) { return; }
    this.c.lastRelayEvent = d.type || '?';

    if (d.type === 'setup') {
      this.toApp({ type: 'status', state: 'ready' });
      if (this.mode === 'ai') { const g = aiGreeting(this.booking); if (g) { this.aiLog.push({ r: 'assistant', t: g }); this.toApp({ type: 'ai', who: 'ai', text: g }); }
        else if (this.booking && this.booking.bridge) { this.toApp({ type: 'ars', state: 'listen', text: '포도야가 자동 안내를 듣는 중이에요' }); this.holdTimer(AI_HOLD_SEC * 3, '자동 안내에서 상담원 연결까지 가지 못해 끊었어요'); } }
      return;
    }

    // v7.3 📞 AI 예약 전화: 가게가 한 말 → 포도야가 대답 (번역 아님)
    if (this.mode === 'ai' && d.type === 'prompt') {
      if (d.last === false) return;
      const said = String(d.voicePrompt || '').trim();
      if (!said) return;
      this.c.prompts++;
      this.toApp({ type: 'ai', who: 'shop', text: said });
      this.aiLog.push({ r: 'user', t: said.slice(0, 300) });
      if (this.aiBusy) { this.aiNext = 'y'; return; }   // 대답하는 중에 또 말하면, 끝난 뒤 한 번 더 대답
      await this.aiTurn();
      return;
    }

    // 상대가 말한 것이 글자로 옵니다
    if (d.type === 'prompt') {
      if (d.last === false) return;              // 중간 조각은 건너뜁니다
      const said = String(d.voicePrompt || '').trim();
      if (!said) return;
      this.c.prompts++;
      this.toApp({ type: 'heard', dir: 'peer', text: said });

      try {
        const opt = this.transOpt();
        this.remember('peer', said);
        const mine = await translateStream(this.env, said, this.peer, this.me, piece => {
          this.toApp({ type: 'chunk', dir: 'peer', delta: piece });
          this.c.toApp++;
        }, opt);
        this.toApp({ type: 'line', dir: 'peer', src: said, text: mine });
      } catch (e) {
        this.c.lastErr = '번역 실패: ' + e.message;
        this.toApp({ type: 'error', text: '번역 실패: ' + e.message });
      }
      return;
    }

    if (d.type === 'interrupt') { this.toApp({ type: 'status', state: 'interrupted' }); return; }
    if (d.type === 'error') {
      this.c.lastErr = JSON.stringify(d).slice(0, 300);
      this.toApp({ type: 'error', text: d.description || '통화 오류' });
    }
  }

  /* ---------- 내 폰 → 우리 ---------- */
  async onApp(ev) {
    let d;
    try { d = JSON.parse(await asText(ev.data)); } catch (_) { return; }

    // 내가 한 말(폰에서 이미 글자로 바뀐 것)을 상대 언어로 옮겨 전화에 실어보냅니다
    if (d.type === 'say') {
      const said = String(d.text || '').trim();
      if (!said) return;
      this.c.saysFromApp++;
      try {
        const opt = this.transOpt();
        this.remember('me', said);
        // 조각이 나오는 대로 보내면 Twilio 가 첫 단어부터 바로 말합니다
        const theirs = await translateStream(this.env, said, this.me, this.peer, piece => {
          this.toRelay({ type: 'text', token: piece, last: false });
          this.c.toRelay++;
        }, opt);
        this.toRelay({ type: 'text', token: '', last: true });   // 한 턴 끝
        this.toApp({ type: 'line', dir: 'me', src: said, text: theirs });
      } catch (e) {
        this.c.lastErr = '번역 실패: ' + e.message;
        this.toApp({ type: 'error', text: '번역 실패: ' + e.message });
      }
      return;
    }
    /* v7.5 ✋ 끼어들기: 통화 중 이용자가 보낸 지시 → 포도야가 다음 말부터 반영 */
    if (d.type === 'hint' && this.mode === 'ai') {
      const h = String(d.text || '').replace(/[<>"`{}]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150);
      if (h && !this.aiDone) { this.aiLog.push({ r: 'hint', t: h }); this.toApp({ type: 'hintok', text: h }); }
      return;
    }
    if (d.type === 'bye') this.shutdown('앱 종료');
  }

  // 대화를 기억합니다. 최근 8줄만 들고 있습니다.
  remember(who, src) {
    const s = String(src || '').trim();
    if (!s) return;
    this.hist.push({ who, src: s.slice(0, 200) });
    if (this.hist.length > 8) this.hist = this.hist.slice(-8);
  }
  transOpt() {
    return {
      glossary: this.glossary,
      tone: this.tone,
      context: historyText(this.hist, this.me, this.peer)
    };
  }

  toApp(o) {
    if (this.app && this.app.readyState === 1) {
      try { this.app.send(JSON.stringify(o)); } catch (_) {}
    }
  }
  /* v7.3 📞 AI 예약 전화 — 포도야 한 턴: 대화 기록 → GPT(JSON) → 가게에 말하기 · 결과가 나오면 인사하고 끊기 */
  async aiTurn() {
    this.aiBusy = true;
    try {
      do {
        this.aiNext = '';
        this.aiTurns++;
        /** @type {any} */ let r;
        if (this.aiTurns > AI_MAX_TURNS) r = { say: '통화가 길어져서 다시 연락드릴게요. 감사합니다.', result: 'failed', note: '대화가 너무 길어져 끝냈어요' };
        else {
          try { r = await aiReply(this.env, this.booking, this.aiLog); }
          catch (e) { this.c.lastErr = 'AI 실패: ' + e.message; r = { say: '죄송합니다, 잠시 문제가 생겨서 다시 연락드릴게요.', result: 'failed', note: 'AI 응답 오류' }; }
        }
        if (r.heard_ko) this.toApp({ type: 'ko', who: 'shop', text: r.heard_ko });   // v7.6 🌏 상대 말 한국어
        const say = String(r.say || '').trim().slice(0, 300);
        if (say) {
          this.aiLog.push({ r: 'assistant', t: say });
          this.toRelay({ type: 'text', token: say, last: true });
          this.toApp({ type: 'ai', who: 'ai', text: say, ko: r.say_ko || '' });
        }
        /* v7.6 🎧 ARS 번호 누르기 · 대기 · 상담원 연결 */
        if (this.booking && this.booking.bridge && !this.aiDone) {
          if (r.digits && !this.agent) {
            this.toRelay({ type: 'sendDigits', digits: r.digits });
            this.aiLog.push({ r: 'assistant', t: '(번호 ' + r.digits + ' 누름)' });
            this.toApp({ type: 'ars', state: 'digits', digits: r.digits, text: r.digits + '번을 눌렀어요' });
          }
          if ((r.hold || r.digits) && !this.agent && !this.holdOn) {   // 메뉴를 고르거나 대기 안내가 나오면 그때부터 최대 1분
            this.holdOn = true;
            this.toApp({ type: 'ars', state: 'hold', sec: AI_HOLD_SEC, text: '상담원을 기다리는 중이에요 (최대 ' + AI_HOLD_SEC + '초)' });
            this.holdTimer(AI_HOLD_SEC, '대기가 ' + AI_HOLD_SEC + '초를 넘어 끊었어요');
          }
          if (r.agent && !this.agent) {
            this.agent = true;
            if (this.holdT) { clearTimeout(this.holdT); this.holdT = null; }
            this.aiDone = { result: 'bridge', note: '상담원이 받았어요 — 내 휴대폰으로 전화가 가요. 받아 주세요' };
            this.toApp({ type: 'result', result: 'bridge', note: this.aiDone.note, answers: [], facts: {}, optout: false });
            const wait = Math.min(9000, 1500 + say.length * 110);
            setTimeout(() => { this.toRelay({ type: 'end', handoffData: JSON.stringify(this.aiDone) }); }, wait);
            break;
          }
        }
        if (r.result && r.result !== 'talking' && !this.aiDone) {
          this.aiDone = { result: r.result, note: String(r.note || '').slice(0, 120) };
          this.toApp({ type: 'result', result: r.result, note: this.aiDone.note, answers: r.answers || [], facts: r.facts || {}, optout: !!r.optout });
          if (this.cb) { this.aiDone.facts = r.facts || {}; await this.cbSave(false); }   // v7.7 📩
          if (this.sched) { this.aiDone.facts = r.facts || {}; this.aiDone.answers = r.answers || []; }   // v7.8 ⏰
          if (r.optout && this.to && this.env.LIC) {   // v7.5 다시 걸지 않기 · v7.6 누가 받은 거절인지 + 내 목록
            try {
              const at = new Date().toISOString();
              await this.env.LIC.put('optout:' + this.to, JSON.stringify({ u: this.uk || '', at }), { expirationTtl: 31536000 });
              if (this.uk) await this.env.LIC.put('oo:' + this.uk + ':' + this.to, JSON.stringify({ at, kind: this.booking && this.booking.kind || '' }), { expirationTtl: 31536000 });
            } catch (_) {}
          }
          // 마지막 인사가 다 들리도록 잠깐 기다렸다가 끊는다 (글자 수에 맞춰 대략)
          const wait = Math.min(9000, 1500 + say.length * 110);
          setTimeout(() => { this.toRelay({ type: 'end', handoffData: JSON.stringify(this.aiDone) }); }, wait);
          break;
        }
      } while (this.aiNext && !this.aiDone);
    } finally { this.aiBusy = false; }
  }

  /* v7.8 ⏰ 예약 시간이 되면 건다 — 못 걸면 이유를 받은 결과함에 남김 */
  async alarm() {
    const L = (await this.state.storage.get('items')) || [], now = Date.now();
    const due = L.filter((x) => x.at <= now + 30e3), rest = L.filter((x) => x.at > now + 30e3);
    await this.state.storage.put('items', rest);
    for (const it of due) {
      /* v8.1 예약 전화 끝냄 — 저절로 걸지 않고 '걸지 않음'만 남김 */
      const err = '나중에 걸기가 끝나서 걸지 않았어요 — 필요하면 화면에서 직접 눌러 걸어 주세요';
      if (err && it.uk && this.env.LIC) {
        try { await this.env.LIC.put('ib:' + it.uk + ':' + Date.now(), JSON.stringify({ type: 'sched', from: it.call && it.call.to || '', at: new Date().toISOString(), label: it.label, kind: it.kind, result: 'nocall', note: '⏰ 예약 전화를 걸지 못했어요: ' + err, facts: {}, answers: [], lines: [] }), { expirationTtl: 604800 }); } catch (_) {}
      }
    }
    if (rest.length) await this.state.storage.setAlarm(rest[0].at);
  }

  /* v7.8 ⏰ 예약 전화 결과 — 화면이 없으니 받은 결과함에 남김 (7일) */
  async schedSave(why) {
    if (!this.sched || this.schedSaved || !this.uk || !this.env.LIC) return;
    this.schedSaved = true;
    /** @type {any} */ const d = this.aiDone || {};
    const res = d.result || ({ busy: 'busy', 'no-answer': 'noanswer', failed: 'nocall', canceled: 'nocall' })[why] || 'unknown';
    const it = { type: 'sched', from: this.to, at: new Date().toISOString(), label: this.label, kind: this.booking && this.booking.kind || '', result: res,
                 note: d.note || ({ busy: '상대가 통화 중이었어요', noanswer: '상대가 받지 않았어요', nocall: '연결되지 않았어요', unknown: '결과를 정하지 못했어요' })[res] || '',
                 answers: d.answers || [], facts: d.facts || {}, lines: [] };
    try { await this.env.LIC.put('ib:' + this.uk + ':' + Date.now(), JSON.stringify(it), { expirationTtl: 604800 }); } catch (_) {}
  }

  /* v7.7 📩 다시 걸려 온 전화 기록 — 내 휴대폰으로 연결됐는지 · 포도야가 받아 적은 말 (7일) */
  async cbSave(connected) {
    if (!this.cb || this.cbSaved || !this.uk || !this.env.LIC) return;
    this.cbSaved = true;
    const lines = this.aiLog.filter((x) => x.r === 'user').map((x) => String(x.t).slice(0, 200)).slice(-8);
    if (!connected && !lines.length && !(this.aiDone && this.aiDone.note)) return;   // 아무 말 없이 끊긴 것은 남기지 않음
    const it = { from: this.cb.from, at: new Date().toISOString(), label: this.cb.label || '', kind: this.cb.kind || '', connected: !!connected,
                 note: connected ? '내 휴대폰으로 연결됐어요' : (this.aiDone && this.aiDone.note) || '', facts: (this.aiDone && this.aiDone.facts) || {}, lines };
    try { await this.env.LIC.put('ib:' + this.uk + ':' + Date.now(), JSON.stringify(it), { expirationTtl: 604800 }); } catch (_) {}
  }

  /* v7.6 상담원을 기다리는 시간 제한 (새로 걸면 앞의 것은 지움) */
  holdTimer(sec, note) {
    if (this.holdT) { clearTimeout(this.holdT); this.holdT = null; }
    this.holdT = setTimeout(() => {
      this.holdT = null;
      if (this.agent || this.aiDone) return;
      this.aiDone = { result: 'failed', note };
      this.toApp({ type: 'result', result: 'failed', note, answers: [], facts: {}, optout: false });
      this.toRelay({ type: 'end', handoffData: JSON.stringify(this.aiDone) });
    }, sec * 1000);
  }

  toRelay(o) {
    if (this.relay && this.relay.readyState === 1) {
      try { this.relay.send(JSON.stringify(o)); } catch (_) {}
    }
  }

  shutdown(why) {
    if (this.closed) return;
    this.closed = true;
    if (this.holdT) { try { clearTimeout(this.holdT); } catch (_) {} this.holdT = null; }   // v7.6
    if (this.cb && !this.cbSaved) this.cbSave(false);   // v7.7 상대가 먼저 끊어도 들은 말은 남김
    if (this.sched && !this.schedSaved) this.schedSave(why);   // v7.8 ⏰
    this.toApp({ type: 'status', state: 'ended', why });
    for (const s of [this.relay, this.app]) { try { s && s.close(); } catch (_) {} }
    this.relay = this.app = null;
  }
}

/**
 * Whisper 가 같은 구절을 반복해서 내놓는 경우를 접어냅니다.
 * 거의 무음인 소리를 주면 한 문장을 열 번씩 되풀이하는 알려진 현상입니다.
 */
function dedupeRepeat(text) {
  let s = String(text || '').trim();
  if (!s) return '';

  // 1) 문장 단위로 잇달아 같은 것이 오면 하나만 남깁니다
  const parts = s.split(/(?<=[.!?。？！])\s*/).map(x => x.trim()).filter(Boolean);
  const out = [];
  for (const p of parts) {
    if (out.length && out[out.length - 1] === p) continue;
    out.push(p);
  }
  s = out.join(' ');

  // 2) 문장부호 없이 같은 구절이 세 번 이상 이어지면 하나만 남깁니다
  s = s.replace(/(.{5,80}?)(?:\s*\1){2,}/g, '$1');

  // 3) 그래도 지나치게 길면 자릅니다 (전화 한 마디로는 300자면 충분합니다)
  if (s.length > 300) s = s.slice(0, 300);
  return s.trim();
}

/* ===================== 글자 번역 (게이트웨이 경유) ===================== */

// 말투 지시
const TONE = {
  formal: 'Register: polite and respectful, the way you speak to a client or a senior partner.',
  normal: 'Register: ordinary polite business talk between regular trading partners.',
  casual: 'Register: relaxed and friendly, the way two people who know each other well talk.'
};

function sysPrompt(src, dst, opt) {
  opt = opt || {};
  const s = lname(src), t = lname(dst);
  const lines = [
    `You are a live phone interpreter between two people. Render ONLY the line marked [LINE] from ${s} into ${t}.`,

    // ── 원어민처럼 ──────────────────────────────
    `Do not translate word for word. Say it the way a native ${t} speaker would actually say it`,
    `in this exact situation, out loud, on a phone call. Use the wording, rhythm and softeners`,
    `that native speakers really use. A literal rendering that is grammatically correct but sounds`,
    `foreign is a failure.`,

    // ── 그러나 없는 말은 만들지 않는다 ──────────
    `CRITICAL: never add any fact, promise, date, quantity, reason or offer that was not said.`,
    `This is a business call — an invented delivery date or price becomes a real dispute later.`,
    `Natural wording is required; new information is forbidden. If the speaker was blunt or vague,`,
    `stay blunt or vague — just sound native while doing it.`,

    `Copy numbers, prices, quantities, dates and product codes exactly as spoken.`,
    `Keep it about as long as the original. Do not pad it out.`,
    `Output ONLY the line itself — no quotes, no notes, no romanization, no speaker labels.`,
    `If the line is already in ${t}, repeat it unchanged.`,
    TONE[opt.tone] || TONE.normal
  ];

  // 앞 대화를 보고 "그것", "거기" 같은 말이 무엇인지 알아내라고 시킵니다
  lines.push(
    `Earlier lines are given only as context. Use them to resolve pronouns,`,
    `omitted subjects, and half-finished sentences. Never translate the context itself.`
  );

  // 용어집이 있으면 그대로 쓰게 합니다
  const g = String(opt.glossary || '').trim();
  if (g) {
    lines.push(
      `Always use these fixed translations. They are company terms, partner names and place names:`,
      g.split(/\n+/).map(x => x.trim()).filter(Boolean).slice(0, 80).join(' ; ')
    );
  }
  return lines.join(' ');
}

// 앞 대화를 사람이 읽는 모양으로 만듭니다
function historyText(hist, meLang, peerLang) {
  if (!hist || !hist.length) return '';
  const rows = hist.slice(-6).map(h => {
    const who = h.who === 'me' ? `A(${lname(meLang)})` : `B(${lname(peerLang)})`;
    return `${who}: ${h.src}`;
  });
  return '[CONTEXT — earlier lines, do not translate]\n' + rows.join('\n') + '\n\n';
}

/**
 * 번역을 조각조각 흘려보냅니다.
 * 전체가 끝나기를 기다리지 않아서 체감 지연이 크게 줄어듭니다.
 * onToken(조각) 이 나올 때마다 불리고, 전체 문장을 돌려줍니다.
 */
async function translateStream(env, text, src, dst, onToken, opt) {
  if (!env.OPENAI_API_KEY) throw new Error('OpenAI 키가 없습니다.');
  opt = opt || {};
  const body = (opt.context || '') + '[LINE]\n' + text;
  const res = await fetch(`${OPENAI_HTTP}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: TRANSLATE_MODEL,
      temperature: 0.2,
      max_tokens: 400,
      stream: true,
      messages: [
        { role: 'system', content: sysPrompt(src, dst, opt) },
        { role: 'user', content: body }
      ]
    })
  });
  if (!res.ok || !res.body) {
    const b = await res.text().catch(() => '');
    throw new Error(`번역 실패 HTTP ${res.status} ${b.slice(0, 200)}`);
  }

  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '', full = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl;
    while ((nl = buf.indexOf('\n')) >= 0) {          // SSE 는 줄 단위입니다
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') continue;
      try {
        const j = JSON.parse(payload);
        const piece = j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content;
        if (piece) { full += piece; onToken(piece); }
      } catch (_) {}
    }
  }
  return full.trim();
}

/* ===================== v7.3 📞 AI 예약 전화 ===================== */

// 한국 번호만: 02-333-1234 · 010-… · 1588-… → +82…  (그 밖의 나라는 막는다)
function krPhone(v) {
  let s = String(v || '').replace(/[^\d+]/g, '');
  if (s.startsWith('+82')) s = '0' + s.slice(3);
  else if (s.startsWith('82') && s.length >= 11) s = '0' + s.slice(2);
  if (/^1[5-8]\d{6}$/.test(s)) return '+82' + s;                 // 1588-xxxx 같은 대표번호
  if (!/^0\d{8,10}$/.test(s)) return '';
  return '+82' + s.slice(1);
}

/* v7.3~v7.7 📞 AI 전화 시작 · v7.8 함수로 꺼냄 — 지금 걸기(/api/ai/start)와 ⏰ 예약 전화(CallSession 알람)가 같이 쓴다 */
async function aiStart(env, body, origin, H, opts) {
  if (!env.CALL) return json({ error: 'Durable Object(CALL)가 연결되지 않았습니다.' }, 400, H);
  if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN || !env.TWILIO_PHONE_NUMBER) return json({ error: 'Twilio 설정이 없습니다.' }, 400, H);
  if (!env.OPENAI_API_KEY) return json({ error: 'OpenAI 키가 없습니다.' }, 400, H);
  const to = krPhone(body.to) || intlPhone(body.to);   // v7.6 🌏
  if (!to) return json({ error: '한국 번호, 또는 coverfo 에 등록된 나라의 번호(+나라번호)만 걸 수 있어요.' }, 400, H);
  if (noCall(to)) return json({ error: noCall(to) }, 400, H);   // v8.3 인도·미얀마
  if (to.startsWith('+1')) return json({ error: '미국·캐나다(+1) 번호는 AI 전화를 하지 않아요 — AI 음성 전화에 상대 동의가 필요한 나라라서요. 직접 전화해 주세요.' }, 400, H);   // v8.2 미국·캐나다 (TCPA)
  if (abroadNo(to)) return json({ error: abroadNo(to) }, 400, H);   // v8.5 33개 → v8.6 37개 → v8.7 9개 나라만
  const ix = intlOf(to);
  const bk = body.task ? aiTask(body.task) : aiBooking(body.booking);
  if (!bk) return json({ error: body.task ? '전화로 할 일(질문·조건·이름)이 모자라요.' : '예약 조건(날짜·시간·인원·이름)이 모자라요.' }, 400, H);
  bk.lang = ix ? ix.lang : 'ko-KR'; bk.langName = ix ? ix.name : '한국어';
  /* v7.5 안전 규칙 (v7.6 외국 번호는 그 나라 시각) */
  const kst = new Date(Date.now() + 9 * 3600e3), hr = kst.getUTCHours();
  if (!ix && (hr >= 21 || hr < 8)) return json({ error: '밤 9시~아침 8시에는 AI가 전화하지 않아요. 아침 8시 이후에 다시 걸어 주세요.' }, 400, H);
  if (ix && ix.tz.some((z) => { const h = hourIn(z); return h >= 21 || h < 8; })) return json({ error: '지금 그 나라는 밤 9시~아침 8시라 AI가 전화하지 않아요. 그 나라 낮 시간에 걸어 주세요.' }, 400, H);
  if (/^\+8210\d{7,8}$/.test(to) && body.biz !== true) return json({ error: '휴대폰 번호는 가게·회사 번호라고 확인한 경우에만 걸 수 있어요.' }, 400, H);
  if (ix && body.biz !== true) return json({ error: '외국 번호는 가게·회사·기관 번호라고 확인한 경우에만 걸 수 있어요.' }, 400, H);
  let ixRate = 0;
  if (ix) {   /* v7.9 외국은 유선만 · 요금 확인 */
    const lt = await lineCheck(env, to);
    if (!lt.ok) return json({ error: lineMsg(lt), line: lt.type, notLandline: true }, 400, H);
    ixRate = await rateFor(env, to, ix);
    if (!ixRate) return json({ error: '이 번호의 통화 요금을 확인하지 못해서 걸지 않았어요. 잠시 뒤 다시 해 주세요.' }, 400, H);
  }
  const cUid0 = String(body.uid || ''), uk = ukOf(cUid0);
  /* v7.6 🎧 상담원 받으면 나 연결 — 확인된 내 휴대폰(서버에 있는 것)만 · 고객센터·기관 · 한국 번호 */
  let bridgeMe = '';
  if (body.bridge === true) {
    if (ix) return json({ error: '외국 번호에는 상담원 연결을 할 수 없어요.' }, 400, H);
    if (!(bk.kind === 'cs' || bk.kind === 'public')) return json({ error: '상담원 연결은 고객센터·기관 문의에서만 돼요.' }, 400, H);
    bridgeMe = uk && env.LIC ? (await env.LIC.get('me:' + uk)) || '' : '';
    if (!bridgeMe) return json({ error: '상담원 연결을 쓰려면 먼저 내 휴대폰 번호를 확인해 주세요.', needMe: true }, 400, H);
    if (bridgeMe === to) return json({ error: '내 번호로는 걸 수 없어요.' }, 400, H);
    bk.bridge = true;
  }
  if (env.LIC) {
    try {
      if (await env.LIC.get('optout:' + to)) return json({ error: '이 번호는 AI 전화를 받지 않겠다고 했어요. 직접 걸어 주세요.', optout: true, to }, 400, H);
      const dk = 'aicnt:' + to + ':' + kst.toISOString().slice(0, 10), n = +(await env.LIC.get(dk)) || 0;
      if (n >= 3) return json({ error: '같은 번호에는 하루 3번까지만 AI가 전화해요. 내일 다시 하거나 직접 걸어 주세요.' }, 400, H);
      const uk2 = uk ? 'aiu:' + uk + ':' + kst.toISOString().slice(0, 10) : '', un = uk2 ? +(await env.LIC.get(uk2)) || 0 : 0;   // v7.7 👤
      if (uk2 && un >= AI_USER_DAY) return json({ error: `AI 전화는 한 사람이 하루 ${AI_USER_DAY}통까지 걸 수 있어요. 내일 다시 해 주세요.` }, 400, H);
      await env.LIC.put(dk, String(n + 1), { expirationTtl: 172800 });
      if (uk2) await env.LIC.put(uk2, String(un + 1), { expirationTtl: 172800 });
    } catch (_) {}
  }

  const cUid = String(body.uid || '');
  const lic = await cdCheck(env, cUid, true);
  if (!lic.ok) return json({ error: lic.reason, needCredit: true }, 402, H);
  const rate = ix ? ixRate : CD_PHONE;   // v7.6 · v7.9 새 나라는 Twilio 가격으로
  if (lic.balance < (bridgeMe ? AI_BRIDGE_CD : rate)) return json({ error: `크레딧이 모자라요. 이 통화는 1분 ${bridgeMe ? AI_BRIDGE_CD : rate}크레딧이에요.`, needCredit: true }, 402, H);
  const maxMin = bridgeMe ? Math.max(1, Math.min(AI_BRIDGE_MAX_MIN, Math.floor(lic.balance / AI_BRIDGE_CD)))
                          : Math.max(1, Math.min(AI_MAX_MIN, Math.floor(lic.balance / rate)));

  const room = 'ai' + crypto.randomUUID().replace(/-/g, '').slice(0, 10);
  const stub = env.CALL.get(env.CALL.idFromName(room));
  await stub.fetch(new Request('https://do/config', {
    method: 'POST', body: JSON.stringify({ room, me: 'KO', peer: 'KO', mode: 'ai', booking: bk, to, uk, rate, bridgeMe, maxMin, sched: !!(opts && opts.sched), label: String(body.label || '').replace(/[<>"`{}]/g, ' ').trim().slice(0, 30) })
  }));

  const auth = btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`);
  const form = new URLSearchParams();
  form.append('To', to);
  form.append('From', env.TWILIO_PHONE_NUMBER);
  form.append('Url', `${origin}/twiml/ai/${room}`);
  form.append('StatusCallback', `${origin}/api/rt/status?room=${room}`);
  for (const ev of ['initiated', 'ringing', 'answered', 'completed']) form.append('StatusCallbackEvent', ev);
  form.append('Timeout', '30');
  form.append('TimeLimit', String(maxMin * 60));
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Calls.json`, {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form
  });
  const d = await res.json().catch(() => ({}));
  if (d.code === 21215 || d.code === 21216) return json({ error: 'coverfo 전화 회선에서 이 나라로 거는 것이 아직 켜져 있지 않아요 (관리자 설정 · Twilio 나라 허용).', geo: true }, 400, H);   // v7.9
  if (d.code || !d.sid) return json({ error: d.message || '전화를 걸지 못했어요.' }, 400, H);
  await stub.fetch(new Request('https://do/callsid', { method: 'POST', body: JSON.stringify({ callSid: d.sid }) }));
  try { await env.LIC.put('call:' + d.sid, cUid, { expirationTtl: 43200 }); } catch (_) {}
  if (rate !== CD_PHONE) { try { await env.LIC.put('rate:' + d.sid, String(rate), { expirationTtl: 43200 }); } catch (_) {} }
  /* v7.7 📩 이 번호에서 다시 걸려 오면 누구에게 알릴지 (48시간) */
  if (uk) { try { await env.LIC.put('cb:' + to, JSON.stringify({ uk, at: new Date().toISOString(), kind: bk.kind || 'book', lang: bk.lang || 'ko-KR', label: String(body.label || '').replace(/[<>"`{}]/g, ' ').trim().slice(0, 30) }), { expirationTtl: CB_HOURS * 3600 }); } catch (_) {} }

  return json({
    ok: true, room, callSid: d.sid, 최대통화분: maxMin, 분당크레딧: rate, 연결분당크레딧: bridgeMe ? AI_BRIDGE_CD : 0, 말: bk.langName,
    wsUrl: `${origin.replace(/^http/, 'ws')}/rt/app?room=${room}`
  }, 200, H);
}

/* v7.6 🌏 외국 번호 (+81·+1·+66·+84·+86) → '+국가번호…' · 아니면 '' */
function intlPhone(v) {
  let s = String(v || '').trim().replace(/[^\d+]/g, '');
  if (s.startsWith('00')) s = '+' + s.slice(2);
  if (!s.startsWith('+')) return '';
  const d = s.slice(1);
  for (const cc of AI_CC) {   // v7.9 긴 나라번호부터
    if (!d.startsWith(cc)) continue;
    const x = AI_INTL[cc];
    let rest = d.slice(cc.length);
    if (cc !== '1' && !x.keep0 && rest.startsWith('0')) rest = rest.slice(1);
    if (cc === '52' && /^1\d{10}$/.test(rest)) rest = rest.slice(1);   // v8.5 멕시코 휴대폰 옛 형식 +52 1… → +52 … (2019년부터 1 없이)   // +81 03… → +81 3… (이탈리아는 0 을 그대로)
    if (cc === '1' ? !/^[2-9]\d{9}$/.test(rest) : !/^\d{6,13}$/.test(rest)) return '';
    const full = '+' + cc + rest;
    if (x.only && !x.only.test(full)) return '';   // +7 은 카자흐스탄(+76·+77)만
    return full;
  }
  return '';
}
function intlOf(to) {
  if (!to || to.startsWith('+82')) return null;
  for (const cc of AI_CC) if (to.startsWith('+' + cc)) return AI_INTL[cc];
  return null;
}
/* v7.9 회선 종류 (Twilio Lookup v2 line_type_intelligence) — 유선·대표번호만 true · 30일 기억 */
async function lineCheck(env, to) {
  const k = 'lt:' + to;
  try { const c = env.LIC && await env.LIC.get(k); if (c) return JSON.parse(c); } catch (_) {}
  let out = { ok: false, type: 'unknown' };
  try {
    const auth = btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`);
    const r = await fetch(`https://lookups.twilio.com/v2/PhoneNumbers/${encodeURIComponent(to)}?Fields=line_type_intelligence`, { headers: { Authorization: `Basic ${auth}` } });
    const j = await r.json().catch(() => ({}));
    const t = String((j.line_type_intelligence && j.line_type_intelligence.type) || 'unknown');
    out = { ok: LT_OK.includes(t), type: t };
    if (!r.ok) out = { ok: false, type: 'unknown', err: true };
  } catch (_) { out = { ok: false, type: 'unknown', err: true }; }
  if (!out.err) { try { env.LIC && await env.LIC.put(k, JSON.stringify(out), { expirationTtl: 30 * 86400 }); } catch (_) {} }
  return out;
}
function lineMsg(lt) {
  if (lt.err) return '이 번호가 유선(가게 대표번호)인지 확인하지 못해서 AI가 걸지 않아요. 잠시 뒤 다시 하거나 직접 전화해 주세요.';
  return lt.type === 'mobile' || lt.type === 'nonFixedVoip' || lt.type === 'personal'
    ? '휴대폰·개인 번호에는 AI가 전화하지 않아요 (외국은 가게 유선 번호만). 직접 전화해 주세요.'
    : '유선(가게 대표번호)으로 확인되지 않은 번호라 AI가 전화하지 않아요. 직접 전화해 주세요.';
}
/* v7.9 분당 요금 — 예전 5개 나라는 고정, 새 나라는 Twilio 가격 API(그 번호의 분당 요금 중 큰 값) · 7일 기억 */
async function rateFor(env, to, ix) {
  if (!ix) return CD_PHONE;
  const k = 'pr:' + to;   /* 예전 5개 나라도 그 번호 원가가 더 비싸면(예: +1 카리브해 나라) 원가 기준이 큰 쪽 */
  let usd = 0;
  try { const c = env.LIC && await env.LIC.get(k); if (c) usd = +c; } catch (_) {}
  if (!usd) {
    try {
      const auth = btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`);
      const q = env.TWILIO_PHONE_NUMBER ? '?OriginationNumber=' + encodeURIComponent(env.TWILIO_PHONE_NUMBER) : '';
      const r = await fetch(`https://pricing.twilio.com/v2/Voice/Numbers/${encodeURIComponent(to)}${q}`, { headers: { Authorization: `Basic ${auth}` } });
      const j = await r.json().catch(() => ({}));
      const ps = Array.isArray(j.outbound_call_prices) ? j.outbound_call_prices : [];
      usd = Math.max(0, ...ps.map((p) => +p.current_price || +p.base_price || 0));
      if (String(j.price_unit || 'USD').toUpperCase() !== 'USD') usd = 0;
    } catch (_) { usd = 0; }
    if (usd > 0) { try { env.LIC && await env.LIC.put(k, String(usd), { expirationTtl: 7 * 86400 }); } catch (_) {} }
  }
  if (!(usd > 0)) return ix.cd || 0;
  const calc = CD_PHONE + Math.round(usd * KRW_PER_USD * RATE_MARGIN / WON_PER_CD);
  return ix.cd ? Math.max(ix.cd, calc) : calc;
}
function hourIn(tz) {
  try { return parseInt(new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', hourCycle: 'h23' }).format(new Date()), 10); } catch (_) { return 12; }
}
/* v7.6 이용자 열쇠 — coverfo 표(cf.<내용>.<서명>)의 내용 속 u. 서명 확인은 cdBalance(coverfo)가 한다 */
function ukOf(uid) {
  if (!isCf(uid)) return '';
  try {
    const p = String(uid).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(p + '==='.slice((p.length + 3) % 4)), (c) => c.charCodeAt(0))));
    return o && o.u ? 'cf:' + String(o.u).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64) : '';
  } catch (_) { return ''; }
}

function aiBooking(b) {
  if (!b || typeof b !== 'object') return null;
  const t = (x, n) => String(x == null ? '' : x).replace(/[<>"`{}]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
  const o = {
    shop: t(b.shop, 60), date: t(b.date, 30), time: t(b.time, 20),
    ppl: Math.max(1, Math.min(30, parseInt(b.ppl, 10) || 0)),
    who: t(b.who, 12), opts: t(b.opts, 60),
    voice: AI_VOICES.includes(b.voice) ? b.voice : AI_VOICE_DEFAULT,   // v7.4
    style: AI_STYLES[b.style] ? b.style : AI_STYLE_DEFAULT,
    /* v8.0 aiTask 와 같은 모양으로 (aiSystem 이 questions·detail 등을 읽음) */
    kind: 'book', questions: [], detail: '', want: '', ref: '', from: '', to: '', cancelOk: false
  };
  if (!o.shop || !o.date || !o.time || !o.ppl || !o.who) return null;
  return o;
}

/* v7.5 목적별 전화 — 화면이 보내는 task 를 정리 (카카오 장소 이름은 받지도 AI에 넣지도 않음) */
const AI_KINDS = ['book', 'change', 'ask', 'quote', 'cs', 'public'];
function aiTask(b) {
  if (!b || typeof b !== 'object') return null;
  const t = (x, n) => String(x == null ? '' : x).replace(/[<>"`{}]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
  const kind = AI_KINDS.includes(b.kind) ? b.kind : 'book';
  const o = {
    kind, who: t(b.who, 12), date: t(b.date, 30), time: t(b.time, 20), ppl: Math.max(0, Math.min(30, parseInt(b.ppl, 10) || 0)), opts: t(b.opts, 60),
    from: t(b.from, 40), to: t(b.to, 40), cancelOk: b.cancelOk === true,
    questions: (Array.isArray(b.questions) ? b.questions : []).map((q) => t(q, 60)).filter(Boolean).slice(0, 6),
    detail: t(b.detail, 200), want: t(b.want, 30), ref: t(b.ref, 30),
    voice: AI_VOICES.includes(b.voice) ? b.voice : AI_VOICE_DEFAULT, style: AI_STYLES[b.style] ? b.style : AI_STYLE_DEFAULT
  };
  if (kind === 'book' && !(o.date && o.time && o.ppl && o.who)) return null;
  if (kind === 'change' && !(o.who && o.from && (o.to || o.cancelOk))) return null;
  if ((kind === 'ask' || kind === 'public') && !o.questions.length) return null;
  if (kind === 'quote' && !(o.detail || o.questions.length)) return null;
  if (kind === 'cs' && !o.detail) return null;
  return o;
}

function aiGreeting(b) {
  if (!b) return '';
  if (b.bridge) return '';   // v7.6 상담원 연결(ARS): 먼저 듣는다
  if (b.kind === 'cb') return AI_GREET_CB[b.lang] || AI_GREET_CB['ko-KR'];   // v7.7 📩 다시 걸려 온 전화
  if (b.lang && b.lang !== 'ko-KR') return AI_GREET_INTL[b.lang] || AI_GREET_INTL['en-US'];   // v7.6 🌏 첫마디는 고정, 용건은 다음 말부터
  const me = '안녕하세요, 저는 coverfo의 AI 비서 포도야입니다. ';
  const k = b.kind || 'book';
  if (k === 'change') return me + `${b.who} 님 대신 예약 건으로 전화드렸어요. ${b.from} ${b.who} 님 이름으로 된 예약을 ` + (b.to ? `${b.to}(으)로 바꿀 수 있을까요?` : '취소하고 싶어서요.');
  if (k === 'ask' || k === 'public') return me + `손님 대신 몇 가지 여쭤보려고 전화드렸어요. ${b.questions[0]}`;
  if (k === 'quote') return me + `손님 대신 견적 문의드리려고 전화드렸어요. ` + (b.detail ? b.detail + ' ' : '') + (b.questions[0] ? b.questions[0] : '대략 얼마 정도 할까요?');
  if (k === 'cs') return me + `${b.who ? b.who + ' 님' : '손님'} 대신 문의드리려고 전화드렸어요. ${b.detail}`;
  return me + `${b.who} 님 대신 예약 문의드리려고 전화드렸어요. ` +
         `${b.date} ${b.time}에 ${b.ppl}명 예약 가능할까요?` + (b.opts ? ` 가능하면 ${b.opts}(으)로 부탁드려요.` : '');
}

function aiSystem(b) {
  const k = b.kind || 'book';
  const head = {
    book: `지금 가게에 전화를 걸어 손님 대신 예약을 잡는 중이다. 상대는 가게 직원(사장님)이다.\n예약 조건: 날짜 ${b.date}, 시간 ${b.time}, 인원 ${b.ppl}명, 예약자 이름 ${b.who}` + (b.opts ? `, 요청 ${b.opts}` : '') + '.',
    change: `지금 가게에 전화를 걸어 손님(${b.who})의 기존 예약을 바꾸는 중이다. 기존 예약: ${b.from}.` + (b.to ? ` 바꾸고 싶은 시간: ${b.to}.` : '') + (b.cancelOk ? (b.to ? ' 바꿀 수 없으면 취소해 달라고 한다.' : ' 예약 취소를 부탁한다.') : ' 바꿀 수 없으면 취소하지 말고 가능한 시간만 물어 확인한다.'),
    ask: `지금 가게(업체)에 전화를 걸어 손님 대신 궁금한 것을 묻는 중이다. 물어볼 것: ${b.questions.join(' / ')}.` + (b.detail ? ` 참고: ${b.detail}.` : ''),
    quote: `지금 업체에 전화를 걸어 손님 대신 견적(가격)을 묻는 중이다. 내용: ${b.detail || '(없음)'}.` + (b.questions.length ? ` 물어볼 것: ${b.questions.join(' / ')}.` : ' 가격, 가능한 날짜, 추가 비용을 묻는다.'),
    cs: `지금 고객센터(업체)에 전화를 걸어 손님 대신 문의하는 중이다. 문의 내용: ${b.detail}.` + (b.want ? ` 원하는 것: ${b.want}.` : '') + (b.ref ? ` 주문·접수번호: ${b.ref}.` : '') + (b.who ? ` 손님 이름: ${b.who}.` : ''),
    public: `지금 공공기관(민원 안내)에 전화를 걸어 손님 대신 일반적인 안내를 묻는 중이다. 물어볼 것: ${b.questions.join(' / ')}.` + (b.detail ? ` 참고: ${b.detail}.` : ''),
    cb: `얼마 전 손님 대신 전화했던 곳${b.label ? '(손님 메모: ' + b.label + ')' : ''}에서 다시 전화가 왔다. 손님은 지금 전화를 받을 수 없어서, 상대가 손님께 전할 말을 듣고 받아 적는 중이다.`
  }[k];
  const goal = {
    book: [
      `- 원하는 시간이 안 되면 가게가 말한 가능한 시간을 정중히 물어 확인만 하고, 확정하지 않고 "손님께 확인 후 다시 연락드리겠습니다"로 마무리한다 (result=failed, note에 가능한 시간).`,
      `- 대기 시간 안내를 받으면 괜찮다고 하고 예약을 이어서 잡는다 (note에 대기 시간).`,
      `- 가게가 예약을 받아 주면 조건을 한 번 되읽어 확인하고 감사 인사로 마무리한다 (result=confirmed).`,
      `- 예약을 안 받는 가게, 만석, 영업 종료면 감사 인사 후 마무리 (result=failed).`],
    change: [
      `- 예약을 바꾸거나(또는 허락된 경우 취소) 확인되면 바뀐 내용을 한 번 되읽고 마무리 (result=confirmed, facts.time에 바뀐 시간 또는 "취소").`,
      `- 바꿀 수 없고 취소도 허락되지 않았으면 가능한 시간만 물어 note에 적고 마무리 (result=failed).`,
      `- 예약을 찾지 못하면 그대로 감사 인사 후 마무리 (result=failed, note에 이유).`],
    ask: [
      `- 물어볼 것을 하나씩 짧게 묻고, 답을 들으면 다음 질문으로 넘어간다. 다 들으면 감사 인사로 마무리 (result=done).`,
      `- 상대가 모른다고 하면 그 질문은 "모름"으로 두고 넘어간다.`],
    quote: [
      `- 견적을 내는 데 필요한 것을 상대가 물으면 내용 안에서만 답하고, 모르는 것은 "손님께 확인해서 다시 연락드릴게요"라고 한다.`,
      `- 가격·가능한 날짜·추가 비용을 듣고 감사 인사로 마무리 (result=done, facts.price·facts.date에 적기).`,
      `- 계약·예약금·방문 약속은 절대 확정하지 않는다.`],
    cs: [
      `- 문의 내용을 설명하고 처리 방법·처리 예정일·접수번호·담당자를 묻는다. 들으면 되읽고 감사 인사로 마무리 (result=done, facts.ref·facts.date·facts.person에 적기).`,
      `- 상대가 본인확인(생년월일·휴대폰 인증·주소·결제 정보 등)을 요구하면 "본인확인은 손님께서 직접 하시도록 전하겠습니다"라고 하고 마무리 (result=handoff, note "본인확인 필요").`],
    public: [
      `- 일반 안내(준비물·운영 시간·처리 기간·방문 필요 여부 등)만 묻는다. 개인 민원 처리는 하지 않는다. 다 들으면 감사 인사로 마무리 (result=done).`],
    cb: [
      `- 상대가 하는 말을 잘 듣고, 날짜·시간·가격·예약번호 같은 중요한 내용은 한 번 되읽어 확인한다. 새로 약속하거나 확정하지 않는다.`,
      `- 손님 이름·연락처는 알려 주지 않는다. "손님께서 직접 다시 연락드리겠습니다"라고만 한다.`,
      `- 다 들으면 "손님께 그대로 전해 드릴게요. 감사합니다."로 마무리 (result=done, note에 상대가 전한 말을 한국어로 한두 문장 요약, facts 채우기).`]
  }[k];
  const intl = b.lang && b.lang !== 'ko-KR';
  const bridge = !!b.bridge;
  return [
    `너는 coverfo의 AI 전화 비서 "포도야"다. ` + head,
    k === 'cb' ? `통화 첫마디(인사 + AI임을 밝힘 + 전할 말을 남겨 달라는 부탁)는 이미 했다. 이어서 듣는다.`
      : bridge ? `아직 아무 말도 하지 않았다. 고객센터가 자동응답(ARS)으로 받을 수 있다. 사람(상담원)이 받기 전까지는 말하지 않는다.`
      : intl ? `통화 첫마디(인사 + AI임을 밝힘)는 이미 했다. 다음 말에서 용건을 짧게 말하고 이어서 대화한다.`
      : `통화 첫마디(인사 + AI임을 밝힘 + 용건)는 이미 했다. 이어서 대화한다.`,
    AI_STYLES[b.style] || AI_STYLES[AI_STYLE_DEFAULT],
    `규칙:`,
    intl ? `- 상대에게 하는 말(say)은 반드시 ${b.langName}로, 그 나라 전화 예절에 맞는 정중한 말로 짧게 1~2문장. 목록·기호·이모지 금지. 손님 이름·날짜·시간은 ${b.langName}로 옮겨 말한다.`
         : `- 한국어 존댓말로, 전화에서 말하듯 짧게 1~2문장. 목록·기호·이모지 금지.`,
    ...(intl ? [`- say_ko 에는 say 를 한국어로 옮긴 것, heard_ko 에는 상대가 방금 한 말을 한국어로 옮긴 것을 넣는다. note·answers·facts 는 모두 한국어로 적는다.`] : []),
    ...(bridge ? [
      `- 🎧 ARS·대기 대신: 자동 안내가 메뉴를 말하면, 손님의 문의(${b.detail})에 맞고 상담원과 통화하는 쪽으로 가는 메뉴 번호를 골라 digits 에 넣고 say 는 빈 문자열로 둔다 (digits 는 0-9, *, # 중 1~2자리만).`,
      `- 자동 안내가 주민번호·생년월일·카드번호·주문번호·휴대폰번호 같은 숫자를 누르라고 하면 절대 누르지 않는다. "상담원 연결" 메뉴(보통 0번이나 9번)를 고르거나 기다린다.`,
      `- 대기 음악·"잠시만 기다려 주십시오"·"상담원이 통화 중" 같은 안내가 나오면 hold=true, say 는 빈 문자열.`,
      `- 사람 상담원이 직접 말을 걸면(예: "네 고객센터 OOO입니다") agent=true 로 하고 say 는 "안녕하세요, 저는 AI 비서 포도야입니다. 문의하실 손님을 바로 연결해 드릴게요. 잠시만 기다려 주세요." 처럼 짧게. 이때 result 는 talking 으로 둔다.`,
      `- 사람인지 자동 안내인지 애매하면 말하지 말고 한 번 더 듣는다 (say 빈 문자열).`] : []),
    `- 주민등록번호·카드번호·계좌번호·비밀번호·인증번호·주소·전화번호 같은 개인정보는 절대 말하지 않는다. 손님 연락처는 모른다고 한다.`,
    `- 조건 밖의 약속(다른 시간 확정, 결제, 예약금, 계약)은 절대 하지 않는다.`,
    ...goal,
    `- 상대가 AI와 통화하기 싫다거나 사람을 원하면 사과하고 "손님께서 직접 다시 연락드리겠습니다"로 마무리 (result=handoff). 앞으로 AI 전화를 받지 않겠다고 분명히 말하면 optout=true.`,
    ...(bridge ? [] : [`- 기계 음성(ARS)이 번호를 누르라고 하면 누를 수 없으니 정중히 끊는다 (result=handoff, note "ARS 메뉴라 직접 걸어야 해요").`]),
    `- [손님 지시]로 시작하는 메시지는 통화 중 손님이 화면에서 보낸 추가 부탁이다. 위 규칙 안에서 다음 말부터 따른다.`,
    `- 상대 말이 잘 안 들리거나 엉뚱하면 짧게 다시 여쭌다.`,
    `반드시 JSON 하나로만 답한다: {"say":"상대에게 할 말","result":"talking|confirmed|done|failed|handoff","note":"손님에게 남길 한 줄 메모","answers":[{"q":"질문","a":"들은 답"}],"facts":{"price":"","date":"","time":"","ref":"","person":""},"optout":false` + (intl ? `,"say_ko":"say 의 한국어","heard_ko":"상대 말의 한국어"` : '') + (bridge ? `,"digits":"","hold":false,"agent":false` : '') + `}`,
    `answers·facts는 통화를 마칠 때(result가 talking이 아닐 때) 들은 내용만 채운다. 들은 적 없는 내용은 비워 둔다.`
  ].join('\n');
}

async function aiReply(env, b, log) {
  const msgs = [{ role: 'system', content: aiSystem(b) }];
  for (const m of log.slice(-20)) {
    if (m.r === 'hint') { msgs.push({ role: 'system', content: '[손님 지시] ' + m.t }); continue; }   // v7.5 ✋ 끼어들기
    msgs.push({ role: m.r === 'assistant' ? 'assistant' : 'user', content: m.r === 'assistant' ? JSON.stringify({ say: m.t, result: 'talking', note: '' }) : m.t });
  }
  const res = await fetch(`${OPENAI_HTTP}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: AI_MODEL, temperature: 0.3, max_tokens: 450, response_format: { type: 'json_object' }, messages: msgs })
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const j = await res.json();
  const txt = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content || '{}';
  /** @type {any} */ let o = {};
  try { o = JSON.parse(txt); } catch (_) { o = { say: String(txt).slice(0, 200), result: 'talking' }; }
  if (!['talking', 'confirmed', 'done', 'failed', 'handoff'].includes(o.result)) o.result = 'talking';
  /* v7.5 결과 정리 (화면으로 보낼 것만 · 길이 제한) */
  const c = (x, n) => String(x == null ? '' : x).replace(/[<>]/g, ' ').trim().slice(0, n);
  o.answers = Array.isArray(o.answers) ? o.answers.slice(0, 8).map((x) => ({ q: c(x && x.q, 60), a: c(x && x.a, 120) })).filter((x) => x.q || x.a) : [];
  const f = o.facts && typeof o.facts === 'object' ? o.facts : {};
  o.facts = {}; for (const k of ['price', 'date', 'time', 'ref', 'person']) { const v = c(f[k], 60); if (v) o.facts[k] = v; }
  o.optout = o.optout === true;
  /* v7.6 🎧 ARS 번호 · 대기 · 상담원 / 🌏 한국어 자막 */
  o.digits = /^[0-9*#]{1,2}$/.test(String(o.digits || '')) ? String(o.digits) : '';
  o.hold = o.hold === true; o.agent = o.agent === true;
  o.say_ko = c(o.say_ko, 300); o.heard_ko = c(o.heard_ko, 300);
  return o;
}

/* ===================== 유틸 ===================== */

// WebSocket 메시지는 글자로 올 수도, 바이너리로 올 수도 있습니다
async function asText(data) {
  if (typeof data === 'string') return data;
  if (data instanceof ArrayBuffer) return new TextDecoder().decode(data);
  if (data && typeof data.text === 'function') return await data.text();
  if (data && typeof data.arrayBuffer === 'function') {
    return new TextDecoder().decode(await data.arrayBuffer());
  }
  return String(data);
}

const escXml = s => String(s).replace(/[&<>"']/g,
  c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;' }[c]));

function cors(request) {
  const origin = request.headers.get('Origin') || '';
  return {
    'Access-Control-Allow-Origin': ALLOWED.includes(origin) ? origin : ALLOWED[0],
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin'
  };
}
const xml = body => new Response(body, { headers: { 'Content-Type': 'text/xml' } });
const json = (obj, status = 200, H = {}) =>
  new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', ...H } });
