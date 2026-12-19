// Everything a ref sees, in Hebrew, English and Russian.
export const LANGS = { he: 'עברית', en: 'English', ru: 'Русский' };

const T = {
  en: {
    games: 'Games', me: 'Me', loading: 'Loading…',
    badLink: "This link doesn't work. Ask Josh or Ofer for your personal link.",
    hi: 'Hi', welcomeText: 'This is your personal referee page. Add your email and phone so we can send you game alerts.',
    email: 'Email', phone: 'Phone', start: 'Save & start', later: 'Later',
    openGames: 'Open games', noOpen: 'No open games right now. Check back soon!',
    take: 'Take it', referee: 'Referee', linesman: 'Linesman', crew: 'With',
    youreOn: "You're on! ✓", dropped: 'Game dropped',
    thisMonth: 'This month', bonuses: 'Bonuses', season: 'Season', gamesWord: 'games',
    bonusLeft: (n, amt) => `${n} more ${n === 1 ? 'game' : 'games'} to your next ₪${amt} bonus`,
    bonusEarned: (amt) => `Bonuses earned: ₪${amt}`,
    myNext: 'My next games', noNext: "You don't have any games yet. Tap Games to take one.",
    drop: "Can't make it", lockedDrop: (h) => `Less than ${h}h to go. Message Josh or Ofer.`,
    confirmDrop: 'Drop this game?',
    past: 'Games I worked', details: 'My details', teams: 'Teams I play for or coach (you won’t see their games)',
    language: 'Language', save: 'Save', saved: 'Saved ✓',
    err: {
      already_taken: 'Someone just took that spot.', already_on_game: "You're already on this game.",
      your_team: "That's your team's game.", overlap: 'You have another game at that time.',
      closed: 'That game is closed.', too_late: 'Too late to drop. Message Josh or Ofer.', bad_link: 'Bad link.',
    },
    days: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  },
  he: {
    games: 'משחקים', me: 'אני', loading: 'טוען…',
    badLink: 'הקישור לא עובד. בקשו מג׳וש או עופר את הקישור האישי שלכם.',
    hi: 'היי', welcomeText: 'זה הדף האישי שלך כשופט. הוסף מייל וטלפון כדי שנוכל לשלוח לך התראות על משחקים.',
    email: 'מייל', phone: 'טלפון', start: 'שמור והתחל', later: 'אחר כך',
    openGames: 'משחקים פתוחים', noOpen: 'אין משחקים פתוחים כרגע. בדקו שוב בקרוב!',
    take: 'אני לוקח', referee: 'שופט', linesman: 'קוון', crew: 'עם',
    youreOn: 'נרשמת! ✓', dropped: 'ירדת מהמשחק',
    thisMonth: 'החודש', bonuses: 'בונוסים', season: 'העונה', gamesWord: 'משחקים',
    bonusLeft: (n, amt) => `עוד ${n} ${n === 1 ? 'משחק' : 'משחקים'} לבונוס הבא של ₪${amt}`,
    bonusEarned: (amt) => `בונוסים שהרווחת: ₪${amt}`,
    myNext: 'המשחקים הבאים שלי', noNext: 'אין לך משחקים עדיין. לחץ על משחקים כדי לקחת אחד.',
    drop: 'לא יכול להגיע', lockedDrop: (h) => `נשארו פחות מ-${h} שעות. שלח הודעה לג׳וש או עופר.`,
    confirmDrop: 'לרדת מהמשחק?',
    past: 'משחקים ששפטתי', details: 'הפרטים שלי', teams: 'קבוצות שאני משחק או מאמן בהן (המשחקים שלהן לא יוצגו לך)',
    language: 'שפה', save: 'שמור', saved: 'נשמר ✓',
    err: {
      already_taken: 'מישהו כבר לקח את המקום הזה.', already_on_game: 'אתה כבר רשום למשחק הזה.',
      your_team: 'זה משחק של הקבוצה שלך.', overlap: 'יש לך משחק אחר באותה שעה.',
      closed: 'המשחק סגור.', too_late: 'מאוחר מדי לרדת. שלח הודעה לג׳וש או עופר.', bad_link: 'קישור לא תקין.',
    },
    days: ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'],
  },
  ru: {
    games: 'Игры', me: 'Я', loading: 'Загрузка…',
    badLink: 'Ссылка не работает. Попросите у Джоша или Офера вашу личную ссылку.',
    hi: 'Привет', welcomeText: 'Это ваша личная страница судьи. Добавьте email и телефон, чтобы получать уведомления об играх.',
    email: 'Email', phone: 'Телефон', start: 'Сохранить и начать', later: 'Позже',
    openGames: 'Свободные игры', noOpen: 'Сейчас нет свободных игр. Загляните позже!',
    take: 'Беру', referee: 'Судья', linesman: 'Линейный', crew: 'С',
    youreOn: 'Вы записаны! ✓', dropped: 'Вы снялись с игры',
    thisMonth: 'В этом месяце', bonuses: 'Бонусы', season: 'Сезон', gamesWord: 'игр',
    bonusLeft: (n, amt) => `Ещё ${n} ${n === 1 ? 'игра' : 'игры'} до бонуса ₪${amt}`,
    bonusEarned: (amt) => `Заработано бонусов: ₪${amt}`,
    myNext: 'Мои ближайшие игры', noNext: 'У вас пока нет игр. Нажмите «Игры», чтобы взять игру.',
    drop: 'Не смогу', lockedDrop: (h) => `Осталось меньше ${h} ч. Напишите Джошу или Оферу.`,
    confirmDrop: 'Сняться с этой игры?',
    past: 'Мои отсуженные игры', details: 'Мои данные', teams: 'Команды, где я играю или тренирую (их игры не будут показаны)',
    language: 'Язык', save: 'Сохранить', saved: 'Сохранено ✓',
    err: {
      already_taken: 'Это место только что заняли.', already_on_game: 'Вы уже на этой игре.',
      your_team: 'Это игра вашей команды.', overlap: 'У вас другая игра в это время.',
      closed: 'Игра закрыта.', too_late: 'Слишком поздно. Напишите Джошу или Оферу.', bad_link: 'Неверная ссылка.',
    },
    days: ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'],
  },
};

export function t(lang) {
  return T[lang] || T.he;
}

export const LEAGUE_NAMES = { D1: 'INHL D1', D2: 'INHL D2', MASTERS: 'Masters', U16: 'U16', U13: 'U13', U10: 'U10', GIRLS: 'Girls' };

const TZ = 'Asia/Jerusalem';
export function fmtTime(iso) {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
}
export function fmtDay(iso, lang) {
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short', day: '2-digit', month: '2-digit' }).formatToParts(d);
  const day = parts.find((p) => p.type === 'day').value, month = parts.find((p) => p.type === 'month').value;
  const wd = new Date(d.toLocaleString('en-US', { timeZone: TZ })).getDay();
  return `${t(lang).days[wd]} ${day}/${month}`;
}
export function dayKey(iso) {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: TZ });
}
