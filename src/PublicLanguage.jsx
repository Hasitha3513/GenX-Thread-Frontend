import React, { useEffect, useState } from 'react'
import { t } from './commerce/suite/locale.js'
export const words = {
  Home: ['මුල් පිටුව', 'முகப்பு'],
  Tyres: ['ටයර්', 'டயர்கள்'],
  Machinery: ['යන්ත්‍ර', 'இயந்திரங்கள்'],
  '3D view': ['3D දසුන', '3D காட்சி'],
  Brands: ['වෙළඳ නාම', 'பிராண்டுகள்'],
  About: ['අප ගැන', 'எங்களைப் பற்றி'],
  'Get a Quote': ['මිල විමසන්න', 'விலை கேட்க'],
  'All tyres': ['සියලු ටයර්', 'அனைத்து டயர்கள்'],
  'Request any tyre': ['ටයරයක් ඉල්ලන්න', 'டயர் கோரிக்கை'],
  'Tyre guide': ['ටයර් මාර්ගෝපදේශය', 'டயர் வழிகாட்டி'],
  'Compare tyres': ['ටයර් සසඳන්න', 'டயர்களை ஒப்பிடு'],
  'Tyre finder': ['ටයර් සොයන්න', 'டயர் தேடல்'],
  'Machine Type': ['යන්ත්‍ර වර්ගය', 'இயந்திர வகை'],
  'Tyre Size': ['ටයර් ප්‍රමාණය', 'டயர் அளவு'],
  'Find Tyres': ['ටයර් සොයන්න', 'டயர் தேடுக'],
  'Tyre Catalogue': ['ටයර් නාමාවලිය', 'டயர் பட்டியல்'],
  'All brands': ['සියලු නාම', 'எல்லா பிராண்டுகளும்'],
  'All sizes': ['සියලු ප්‍රමාණ', 'எல்லா அளவுகளும்'],
  'All machines': ['සියලු යන්ත්‍ර', 'எல்லா இயந்திரங்களும்'],
  'Shop by Machinery': ['යන්ත්‍රය අනුව තෝරන්න', 'இயந்திரத்தைத் தேர்ந்தெடுக்கவும்'],
  'Watch film': ['වීඩියෝව බලන්න', 'காணொளி'],
  'Browse tyres': ['ටයර් බලන්න', 'டயர்களைப் பார்க்க'],
  'Ask about tyres': ['ටයර් ගැන විමසන්න', 'டயர் பற்றி கேளுங்கள்'],
  'Search catalogue': ['නාමාවලිය සොයන්න', 'பட்டியலைத் தேடு'],
  'Sign in / My account': ['ගිණුමට පිවිසෙන්න', 'என் கணக்கில் உள்நுழைக'],
  'About HMTP': [
    'ගොඩනැගිලි, කෘෂිකාර්මික, කාර්මික හා ප්‍රවාහන අවශ්‍යතා සඳහා ටයර්, ටියුබ් සහ ෆ්ලැප් අපි ආනයනය කර බෙදාහරිමු. ඔබේ යන්ත්‍රයේ මාදිලිය සහ ටයරයේ පැත්තේ ඡායාරූපයක් අපට එවන්න.',
    'கட்டுமானம், விவசாயம், தொழில் மற்றும் போக்குவரத்துக்கான டயர்கள், டியூப்கள், ஃபிளாப்களை இறக்குமதி செய்து வழங்குகிறோம். பொருத்தமான டயரைத் தேட இயந்திர மாதிரியையும் டயரின் பக்கவாட்டுப் படத்தையும் அனுப்புங்கள்.',
  ],
}
const subjects = [
  ['බර යන්ත්‍ර', 'கனரக இயந்திர'],
  ['ලෝඩර්', 'லோடர்'],
  ['පතල් රථ', 'சுரங்க வாகன'],
  ['ෆෝක්ලිෆ්ට්', 'ஃபோர்க்லிஃப்ட்'],
  ['බැකෝ', 'பேக்கோ'],
  ['ලොරි රථ', 'லொறி'],
  ['යතුරුපැදි', 'மோட்டார் சைக்கிள்'],
  ['4×4 රථ', '4×4 வாகன'],
  ['මෝටර් රථ', 'கார்'],
  ['ට්‍රැක්ටර්', 'டிராக்டர்'],
]
export function useCopy() {
  const [lang, set] = useState('en')
  useEffect(() => {
    const v = localStorage.getItem('hmtp:lang')
    if (['si', 'ta'].includes(v)) {
      set(v)
      document.documentElement.lang = v
    }
  }, [])
  const index = lang === 'si' ? 0 : lang === 'ta' ? 1 : -1
  return {
    lang,
    word: (k) => words[k]?.[index] || t(k, lang),
    film: (id) =>
      index === -1
        ? null
        : {
            a: subjects[id][index],
            b: ['ටයර්', 'டயர்கள்'][index],
            desc: [
              'ප්‍රමාණය, වෙළඳ නාමය හෝ යන්ත්‍රය අනුව ඔබට අවශ්‍ය ටයරය සොයන්න. 1998 සිට ශ්‍රී ලංකාවේ ඔබ වෙනුවෙන්.',
              'அளவு, பிராண்ட் அல்லது இயந்திரத்தின்படி டயரைத் தேர்ந்தெடுக்கவும். 1998 முதல் இலங்கையில் உங்கள் சேவையில்.',
            ][index],
          },
  }
}
export function Language({ lang }) {
  return (
    <select
      className="public-lang"
      aria-label="Language"
      value={lang}
      onChange={(e) => {
        localStorage.setItem('hmtp:lang', e.target.value)
        location.reload()
      }}
    >
      <option value="en">EN</option>
      <option value="si">සිං</option>
      <option value="ta">தமிழ்</option>
    </select>
  )
}
