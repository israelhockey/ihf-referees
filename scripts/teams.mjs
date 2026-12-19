// One name per team, the way the federation website writes it.
// The same short name can mean different teams in different leagues ("Lions" in D1 = Jerusalem, in D2 = Metula).
const BY_LEAGUE = {
  D1: { lions: 'Jerusalem Lions', sharks: "Ra'anana Sharks", kings: 'Netanya Kings', metula: 'Metula North Stars', devils: 'Rishon Devils', chiefs: 'Ashdod Chiefs' },
  D2: { lions: 'Metula Lions', sharks: 'Negev Sharks', bears: 'Jerusalem Bears', jerusalem: 'Jerusalem Bears', 'nes ziona': 'Nes Ziona Dragons', dragons: 'Nes Ziona Dragons' },
  MASTERS: { lions: 'Metula Lions', 'sharks negev': 'B7', 'beer sheva': 'B7', maccabees: 'Golden Maccabees', legion: 'Rishon Legion' },
  U16: { kings: 'Netanya Kings', wings: 'Petach Tikva Wings', dragons: 'Nes Ziona Dragons' },
  U13: { metula: 'Metula North Stars' },
  U10: { 'n kings': 'Netanya Kings', 'ks kings': 'Kfar Saba Kings', wings: 'Petach Tikva Wings' },
  GIRLS: { 'dragons g': 'Nes Ziona Dragons Girls', 'kfar saba': 'Kfar Saba Girls', 'ns girls': 'Metula North Stars Girls', amazonas: 'Rishon Amazonas' },
};
const ANY = {
  'nes ziona dragons': 'Nes Ziona Dragons', dragons: 'Nes Ziona Dragons', 'ashdod chiefs': 'Ashdod Chiefs', chiefs: 'Ashdod Chiefs',
  'rishon devils': 'Rishon Devils', devils: 'Rishon Devils', 'netanya kings': 'Netanya Kings', 'n kings': 'Netanya Kings',
  'kfar saba kings': 'Kfar Saba Kings', 'ks kings': 'Kfar Saba Kings', 'metula north stars': 'Metula North Stars', metula: 'Metula North Stars',
  'metula lions': 'Metula Lions', 'jerusalem lions': 'Jerusalem Lions', lightning: 'Lightning', 'golden maccabees': 'Golden Maccabees',
  maccabees: 'Golden Maccabees', 'jerusalem bears': 'Jerusalem Bears', bears: 'Jerusalem Bears', jerusalem: 'Jerusalem Bears',
  'negev sharks': 'Negev Sharks', 'sharks negev': 'Negev Sharks', "ra'anana sharks": "Ra'anana Sharks",
  'petach tikvah wings': 'Petach Tikva Wings', 'petach tikva wings': 'Petach Tikva Wings', wings: 'Petach Tikva Wings',
  'rishon legion': 'Rishon Legion', legion: 'Rishon Legion', b7: 'B7', 'beer sheva': 'B7',
  'nes ziona dragons girls': 'Nes Ziona Dragons Girls', 'kfar saba girls': 'Kfar Saba Girls', 'rishon amazonas': 'Rishon Amazonas',
  'metula north stars girls': 'Metula North Stars Girls',
};
export function teamName(name, league) {
  const k = String(name || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return (BY_LEAGUE[league] || {})[k] || ANY[k] || String(name || '').trim();
}

export const SITE_LEAGUE = {
  'INHL D1': 'D1', 'INHL D2': 'D2', MASTERS: 'MASTERS', Masters: 'MASTERS', JUNIOR: 'U16', U16: 'U16',
  YOUTH: 'U13', U13: 'U13', KIDS: 'U10', U10: 'U10', GIRLS: 'GIRLS', Girls: 'GIRLS', WOMEN: 'GIRLS',
};
