import React from 'react';

interface ArchiveHeroProps {
  decoration: string;
  mobileLogo: string;
}

export default function ArchiveHero({ decoration, mobileLogo }: ArchiveHeroProps) {
  return (
    <>
            <div id="archive-intro"
                className="relative flex flex-col justify-center min-h-[400px] p-10 overflow-hidden"
                style={{
                    background: 'linear-gradient(295deg, rgb(217, 21, 27) 11%, rgb(156, 27, 33) 100%)'
                }}
            >
                 <div aria-hidden="true" className="absolute inset-0 pointer-events-none" dangerouslySetInnerHTML={{ __html: decoration }} />

                 <div className="relative z-10 max-w-xl">
                        <picture className="contents">
                          <source media="(max-width: 767px)" type="image/avif" srcSet={mobileLogo} />
                          <img
                            src="/Image/top2000-hero.webp"
                            alt="NPO Radio 2 Top 2000"
                            className="max-w-[240px] md:max-w-[350px] -my-12 mb-2 drop-shadow-2xl"
                            loading="eager"
                            fetchPriority="high"
                            width="350"
                            height="418"
                          />
                        </picture>

                         <h1 className="text-3xl md:text-5xl font-bold text-white mb-2 brand-font leading-tight drop-shadow-md">Top 2000 Allertijden</h1>
                         <p className="text-white mb-5">Zoek je favoriete plaat in de jaarlijsten van NPO Radio 2, vergelijk de noteringen vanaf 1999 en bekijk de ranglijst aller tijden.</p>
                         <div className="hero-actions">
                           <a href="#ranglijst" className="hero-primary">Bekijk de lijst</a>
                           <a href="/jaarlijsten" className="hero-secondary">Jaarlijsten</a>
                         </div>
                 </div>
            </div>

    </>
  );
}
