/* Change CURRENT_EVENT to 'christmasNewYear', 'vishuEasterEid', or 'onam'. */
const EVENT_CONFIG = {
  CURRENT_EVENT: 'christmasNewYear',
  GOOGLE_APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbz6ECV34cvCLen9qeeB0x-oQ3a7nD513FLF0-ruGAi6PnYuGRVF-OkEFasyhYHQyCZa_Q/exec',
  EVENTS: {
    christmasNewYear: {
      name: 'Christmas & New Year Celebration',
      shortName: 'Christmas & New Year',
      greeting: 'Merry &\nbright',
      description: 'Celebrate the most wonderful time of the year with good company, warm moments, and the NIRAM community.',
      bannerImageUrl: '', // Optional: paste a public banner image URL, or leave blank for the themed artwork.
      theme: 'winter',
    },
    vishuEasterEid: {
      name: 'Vishu, Easter & Eid Celebration',
      shortName: 'Vishu · Easter · Eid',
      greeting: 'A season\nof joy',
      description: 'A beautiful season, shared traditions, and one wonderful community. We’d love to celebrate together.',
      bannerImageUrl: '',
      theme: 'spring',
    },
    onam: {
      name: 'Onam Celebration',
      shortName: 'Onam',
      greeting: 'Happy\nOnam',
      description: 'Come together for the colors, traditions, and joyful spirit of Onam with the NIRAM community.',
      bannerImageUrl: '',
      theme: 'onam',
    },
  },
};
