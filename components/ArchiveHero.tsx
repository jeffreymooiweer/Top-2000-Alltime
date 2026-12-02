import React from 'react';
import { yearPath } from '../utils/archivePaths.js';

interface ArchiveHeroProps {
  featuredYear: number;
  selectedYear?: string;
  showIntro?: boolean;
}

export default function ArchiveHero({ featuredYear, selectedYear = 'all-time', showIntro = true }: ArchiveHeroProps) {
  return (
    <>
        {showIntro && (
            <div
                className="relative flex flex-col justify-center min-h-[400px] p-10 overflow-hidden"
                style={{
                    background: 'linear-gradient(295deg, rgb(217, 21, 27) 11%, rgb(156, 27, 33) 100%)'
                }}
            >
                 <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                        background: 'url("https://www.nporadio2.nl/svg/header-large.svg") center center / cover no-repeat'
                    }}
                 ></div>

                 <div className="relative z-10 max-w-xl">
                        <img
                            src="/Image/top2000-hero.webp"
                            alt="NPO Radio 2 Top 2000"
                            className="max-w-[240px] md:max-w-[350px] -my-12 mb-2 drop-shadow-2xl"
                            loading="eager"
                            fetchPriority="high"
                            width="350"
                            height="418"
                        />

                         <h1 className="text-3xl md:text-5xl font-bold text-white mb-2 brand-font leading-tight drop-shadow-md">Top 2000 Allertijden</h1>
                         <p className="text-white mb-5">Zoek je favoriete plaat in de jaarlijsten van NPO Radio 2, vergelijk de noteringen vanaf 1999 en bekijk de ranglijst aller tijden.</p>
                         <a href="#ranglijst" className="inline-block bg-white text-[#d00018] px-8 py-3 font-bold uppercase tracking-wider hover:bg-gray-100 transition rounded shadow-lg border-2 border-transparent hover:border-white">
                             BEKIJK DE LIJST
                         </a>
                 </div>
            </div>
        )}

        <nav aria-label="Top 2000 archief" className="flex flex-wrap gap-x-5 gap-y-2 bg-white text-[#a60022] px-4 py-3 font-semibold underline">
          <a href={yearPath(featuredYear)}>Top 2000 {featuredYear}</a>
          <a href="/jaarlijsten">Alle jaarlijsten</a>
          <a href="/allertijden">Lijst aller tijden</a>
          <a href="/artiesten">Artiesten</a>
          <a href="/statistieken">Statistieken en records</a>
          {selectedYear !== 'all-time' && <a href={yearPath(selectedYear)}>Jaarlijst {selectedYear}</a>}
        </nav>

    </>
  );
}
