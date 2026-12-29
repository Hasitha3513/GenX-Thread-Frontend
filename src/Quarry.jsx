import { useCopy } from './PublicLanguage'
import React, { useRef } from 'react'
import { PlayButton, useClock } from './Motion'
import { ArrowUpRight, MapPin, Phone, MessageCircle } from 'lucide-react'
import { storeNumber } from './catalogue'
const story = [
  [
    'Load',
    'At the rock face.',
    'A wheeled excavator fills the truck, one bucket at a time. Check the ground surface and axle loads when comparing tyres.',
    'Excavator tyres',
    'Wheeled Excavators',
  ],
  [
    'Haul',
    'Across the quarry.',
    'The truck carries its load down the haul road. Tell us how far it travels and how much it carries on each trip.',
    'Haul truck tyres',
    'Dump Trucks',
  ],
  [
    'Tip',
    'At the stockpile.',
    'The truck tips its load. A loader takes over to move the stone, ready for the next run.',
    'Loader tyres',
    'Wheel Loaders',
  ],
]
function Wheel({ x, y = 327, r = 40 }) {
  return (
    <g transform={'translate(' + x + ' ' + y + ') scale(' + r / 40 + ')'}>
      <g className="rolling">
        <circle r="40" fill="#211f25" stroke="#19181d" strokeWidth="5" strokeDasharray="8 3" />
        <circle r="29" fill="#403b3d" />
        <circle r="23" fill="#ec921b" stroke="#fcd159" strokeWidth="3" />
        <circle r="14" fill="#b2641e" />
        <circle r="9" fill="#f7b52d" />
        {[0, 60, 120, 180, 240, 300].map((a) => (
          <circle key={a} transform={'rotate(' + a + ')'} cy="-18" r="2" fill="#2e2829" />
        ))}
      </g>
    </g>
  )
}
function Scene({ index }) {
  return (
    <svg
      className={'work-scene phase' + index}
      viewBox="0 0 800 420"
      role="img"
      aria-label={story[index][1]}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#ee8f39" />
          <stop offset=".68" stopColor="#ffe290" />
        </linearGradient>
        <linearGradient id="gravel" x2="0" y2="1">
          <stop stopColor="#ac6237" />
          <stop offset="1" stopColor="#4c322c" />
        </linearGradient>
      </defs>
      <path fill="url(#sky)" d="M0 0H800V420H0Z" />
      <circle cx="590" cy="117" r="75" fill="#ffdc86" opacity=".54" />
      <circle cx="590" cy="117" r="57" fill="#fff4b6" />
      <g fill="#ffdf9a" opacity=".77">
        <path d="M66 72h54q21-21 42-9q26-34 68 2q36-9 69 11H66Z" />
        <path d="M449 135h67q20-9 33-4q30-16 60 7H449Z" />
      </g>
      <path
        stroke="#5e382e"
        strokeWidth="3"
        fill="none"
        d="M602 71q8 0 13 6q3-7 14-9m9-17q5-1 10 4q4-6 9-5m-83 3q5 1 7 5q5-4 10-4"
      />
      <g className="land">
        {[0, 800].map((x) => (
          <g transform={'translate(' + x + ' 0)'} key={x}>
            <path
              fill="#dc8346"
              d="M0 176L110 100L213 184L310 121L388 188L485 153L579 217L710 129L800 176V362H0Z"
            />
            <path
              fill="#b35f32"
              d="M0 188L113 144L245 246L328 213L419 233L550 200L604 247L732 165L800 188V360H0Z"
            />
            <path
              fill="#834431"
              d="M0 162H72L104 203H161L192 250H305L361 294H477L521 266H598L641 220H710L742 162H800V360H0Z"
            />
            <path fill="#533435" d="M0 238H65L153 287H268L379 339H568L637 274H721L769 238H800V378H0Z" />
            <path d="M0 325L90 312L239 351L548 342L742 310L800 325V420H0Z" fill="url(#gravel)" />
            <path d="M0 360H800V380H0Z" fill="#e1a760" />
            {Array.from({ length: 21 }, (_, i) => (
              <path
                key={i}
                fill="#432e2b"
                opacity=".7"
                transform={'translate(' + (10 + ((i * 143) % 760)) + ' ' + (387 + ((i * 51) % 34)) + ')'}
                d="M0 0l9-6 12 2 6 5Z"
              />
            ))}
          </g>
        ))}
      </g>
      <g className="excavator">
        <ellipse cx="141" cy="366" rx="118" ry="7" fill="#39252b88" />
        <path d="M60 312H231L251 343H30Z" fill="#312831" />
        <Wheel x={87} y={336} r={31} />
        <Wheel x={203} y={336} r={31} />
        <path d="M37 266Q37 253 48 253H212L236 290V311H37Z" fill="#ffb92b" stroke="#46292a" strokeWidth="5" />
        <path d="M54 275H107M54 283H107M54 291H107" stroke="#382830" strokeWidth="4" />
        <path d="M130 208H190L212 256V294H130Z" fill="#302b30" stroke="#ffcf55" strokeWidth="7" />
        <path d="M138 217H184L200 251H138Z" fill="#8dacaf" />
        <path d="M172 217V265" stroke="#25292f" strokeWidth="5" />
        <path
          d="M224 293L265 140L352 59L381 62L306 161L248 300Z"
          stroke="#3f3030"
          fill="#ffb42c"
          strokeWidth="5"
        />
        <path d="M230 267L292 130M295 131L357 77" stroke="#e9901c" strokeWidth="10" />
        <path d="M217 262L251 141L336 61" stroke="#39252b" strokeWidth="5" fill="none" />
        <path d="M345 62L362 44L453 160L439 175Z" fill="#ffbc26" stroke="#513431" strokeWidth="4" />
        <path d="M376 47L454 145" stroke="#653927" strokeWidth="8" />
        <circle cx="363" cy="65" r="8" fill="#472f2c" />
        <g className="bucket">
          <path d="M425 148l37-1 37 41-74 6q-15-26 0-46Z" fill="#383036" />
          <path d="M423 166l35 1 20 18-52 1Z" fill="#80503d" />
        </g>
        {Array.from({ length: 10 }, (_, i) => (
          <path
            key={i}
            className="fall"
            style={{ '--delay': i * 0.033 }}
            transform={'translate(' + (454 + ((i * 11) % 52)) + ' 173)'}
            d="M0 0l12-2 3 7-8 7-10-4Z"
            fill={i % 2 ? '#693a29' : '#3c2e2b'}
          />
        ))}
      </g>
      <g className="truck">
        <ellipse cx="565" cy="368" rx="192" ry="10" fill="#39252b88" />
        <path d="M422 275H720V323H432Z" fill="#32292d" />
        <path
          d="M585 244H691L728 293V313H697Q656 259 609 308H563Z"
          fill="#f6ab1e"
          stroke="#4e3029"
          strokeWidth="4"
        />
        <path d="M594 252V188H653L684 252Z" fill="#282c33" stroke="#fabb36" strokeWidth="7" />
        <path d="M606 201H646L663 239H606Z" fill="#86a1a7" />
        <path d="M651 238l-22-37h8l20 37Z" fill="#c3cfc3" />
        <path d="M681 260h23l23 33h-16Z" fill="#343237" />
        <path d="M727 299h-18" stroke="#fff6d6" strokeWidth="7" />
        <g className="tipper">
          <path className="load" d="M402 230L439 202L466 211L483 193L551 221L595 238Z" fill="#593a30" />
          <path
            d="M363 210L556 211L578 174H683V188H593L561 287H429Z"
            fill="#ffbf2e"
            stroke="#49312c"
            strokeWidth="5"
          />
          <path d="M393 225H557L545 273H434Z" fill="#dd771f" />
          <path
            d="M425 220L449 276M459 218L477 276M493 218L504 276M528 218L531 276"
            stroke="#ffba2b"
            strokeWidth="10"
          />
        </g>
        <Wheel x={465} />
        <Wheel x={655} />
      </g>
      <path className="pile" fill="#57372d" d="M90 364L166 327L227 315L268 284L290 298L330 331L382 364Z" />
      <path fill="#3d282a" d="M0 372l49 9 19 24 53-7 33 22H0ZM800 338l-48 43-32 3-40 36H800Z" />
    </svg>
  )
}
export function Quarry({ shop }) {
  const ref = useRef()
  const { index, pick, pause, paused, playing } = useClock(ref, 3, 6200)
  const [, title, copy, link, category] = story[index]
  return (
    <section className={'quarry-story wrap ' + (playing ? 'playing' : '')} ref={ref}>
      <div className="story-copy">
        <div className="kicker">
          <i className="slant" />A shift at the quarry
        </div>
        <div key={title} className="chapter">
          <h2>{title}</h2>
          <p>{copy}</p>
          <button className="link" onClick={() => shop({ category })}>
            {link}
            <ArrowUpRight />
          </button>
        </div>
        <div className="chapter-nav">
          <PlayButton {...{ paused, pause }} name="quarry animation" />
          {story.map(([step], i) => (
            <button key={step} aria-pressed={i === index} onClick={() => pick(i)}>
              {step}
            </button>
          ))}
        </div>
      </div>
      <Scene index={index} />
    </section>
  )
}
export function Contact() {
  const { lang, word } = useCopy()
  return (
    <section id="about" className="about-shop">
      <div className="wrap">
        <div>
          <div className="kicker">
            <i className="slant" />
            Colombo, Sri Lanka &nbsp; / &nbsp; Since 1998
          </div>
          <h2>
            Heavy Machinery
            <br />
            <em>Tyre Point.</em>
          </h2>
          <p>
            {lang !== 'en' ? (
              word('About HMTP')
            ) : (
              <>
                We import and distribute tyres, tubes and flaps for construction, agriculture, industry and
                road transport. Send us your machine model and a photo of the tyre sidewall for help finding a
                match.
              </>
            )}
          </p>
          <div className="actions">
            <a className="btn primary" href={'https://wa.me/' + storeNumber} target="_blank" rel="noreferrer">
              <MessageCircle />
              WhatsApp HMTP
            </a>
            <a className="btn outline" href={'tel:+' + storeNumber}>
              <Phone />
              +94 715 888 111
            </a>
          </div>
        </div>
        <div className="address">
          <MapPin />
          <h3>Visit the shop</h3>
          <p>
            445, Furgason Road, Mattakkuliya,
            <br />
            Colombo 15, Sri Lanka
          </p>
          <a
            href="https://www.google.com/maps/search/?api=1&query=6.9658222,79.866731"
            target="_blank"
            rel="noreferrer"
          >
            Get directions <ArrowUpRight />
          </a>
        </div>
      </div>
    </section>
  )
}
