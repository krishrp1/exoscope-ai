import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { Starfield } from "@/components/common/starfield";
import { CnnExplorer } from "@/components/landing/cnn-explorer";
import { HeroTransit } from "@/components/landing/hero-transit";
import { LiveDatasetFacts } from "@/components/landing/live-facts";
import { ModelFacts } from "@/components/landing/model-facts";
import { ObservatoryHero } from "@/components/landing/observatory-hero";
import { PipelineStages } from "@/components/landing/pipeline-stages";
import { RealLightCurve } from "@/components/landing/real-light-curve";
import { SignalComparison } from "@/components/landing/signal-comparison";
import { buttonVariants } from "@/components/ui/button";
import { NAV_ITEMS } from "@/lib/nav";
import { DevViewButton } from "@/dev-view/header-button";

function Section({ id, eyebrow, title, intro, children }: {
  id: string; eyebrow: string; title: string; intro?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="mx-auto w-full max-w-7xl scroll-mt-20 px-5 py-16 sm:px-8 sm:py-24">
      <p className="eyebrow">{eyebrow}</p>
      <h2 id={`${id}-title`} className="mt-3 max-w-3xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{title}</h2>
      {intro && <div className="mt-4 max-w-3xl text-base leading-relaxed text-muted-foreground">{intro}</div>}
      <div className="mt-10">{children}</div>
    </section>
  );
}

/** The questions a careful reader asks first; every answer is about what this project is and is not. */
const FAQ = [
  { q: "Is a high score a discovery?", a: "No. A score says how planet-like a signal looks to this model. Confirming a planet takes follow-up observation and vetting by astronomers." },
  { q: "Where does the data come from?", a: "Labels come from the Kepler Objects of Interest catalog on Kaggle, unchanged. The light curves were fetched from NASA's MAST archive." },
  { q: "Can I score my own light curve?", a: "Yes. The Detection Studio takes a CSV upload as well as signals from the dataset." },
  { q: "How fair is the 90.4% accuracy?", a: "It is measured on 626 held-out signals, and the splits are grouped by star, so no star in the test set was seen in training." },
  { q: "What is the model?", a: "A small dual-view 1D CNN with 44.6K parameters, after Shallue and Vanderburg (2018). It is an independent re-implementation and has not discovered any planet." },
];

export default function LandingPage() {
  return (
    <>
      <Starfield />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground">
        Skip to content
      </a>
      <header className="glass-bar sticky top-0 z-40">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between px-5 sm:px-8">
          <Link href="/" className="font-semibold tracking-[0.08em]">EXOSCOPE<span className="text-muted-foreground"> AI</span></Link>
          <nav aria-label="Landing sections" className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
            <Link href="#studio" className="hover:text-foreground">Studio</Link>
            <Link href="#science" className="hover:text-foreground">Planet or impostor</Link>
            <Link href="#transit" className="hover:text-foreground">Pipeline</Link>
            <Link href="#cnn" className="hover:text-foreground">The model</Link>
            <Link href="#dataset" className="hover:text-foreground">Dataset</Link>
          </nav>
          <div className="flex items-center gap-3">
            <DevViewButton />
            <Link href="/observatory" className={buttonVariants({ size: "sm" })}><span>Open<span className="max-[380px]:sr-only">&nbsp;observatory</span></span></Link>
          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <ObservatoryHero
          panels={
            <>
              <div className="glass rounded-2xl p-3">
                <p className="eyebrow px-1 pt-1">The transit method</p>
                <HeroTransit compact />
              </div>
              <RealLightCurve />
              <ModelFacts />
            </>
          }>
          <p className="eyebrow">Kepler transit observatory · 1D CNN</p>
          <h1 id="hero-title" className="mt-4 text-4xl font-semibold tracking-tight text-balance sm:text-6xl">
            Which Kepler dips are really planets?
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            A small neural network reads the folded light curve of a Kepler signal and scores it as a confirmed planet
            or a false positive. On 626 signals from stars it never saw during training, it is right about 90% of the time.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/observatory/detect" className={`${buttonVariants({ size: "lg" })} fx-glow fx-magnetic`}>
              Classify a signal <ArrowRight aria-hidden="true" />
            </Link>
            <Link href="#science" className={buttonVariants({ size: "lg", variant: "outline" })}>
              How it works
            </Link>
          </div>
          <p className="mt-6 max-w-xl text-xs leading-relaxed text-muted-foreground">
            A model score is not a discovery. Confirming a planet takes follow-up observation and vetting by astronomers.
          </p>
        </ObservatoryHero>

        <Section id="studio" eyebrow="The Detection Studio" title="Pick a signal, read the score"
          intro={<p>
            Choose a Kepler signal or upload a light curve, see its folded global and local views, then run the model. The
            result shows the score, whether it agrees with the catalog, and what the backend did on the way.
          </p>}>
          <div className="glass overflow-hidden rounded-2xl p-1.5">
            <Image
              src="/landing/detection-studio.webp"
              alt="The Detection Studio: a list of Kepler signals, the folded light curve of Kepler-448 b and its result, CONFIRMED with a score of 0.90, beside the processing steps"
              width={2240}
              height={1980}
              sizes="(min-width: 1280px) 1216px, 100vw"
              className="h-auto w-full rounded-xl"
            />
          </div>
          <Link href="/observatory/detect" className={`${buttonVariants({ size: "lg" })} mt-6`}>
            Open the studio <ArrowRight aria-hidden="true" />
          </Link>
        </Section>

        <Section id="science" eyebrow="01 · Planet or impostor" title="Most dips in a star's light are not planets"
          intro={<p>
            A planet is far too faint to see next to its star, so almost every known exoplanet was found indirectly. For
            four years NASA&apos;s Kepler telescope measured the brightness of about 150,000 stars every 29.4 minutes,
            looking for dips that repeat. Telling a planet from an impostor is the vetting problem this project models.
          </p>}>
          <SignalComparison />
        </Section>

        <Section id="transit" eyebrow="02 · Pipeline" title="From brightness measurements to a score"
          intro={<p>
            Rather than hand-written vetting tests, a convolutional network learns the discriminating shapes from labelled
            examples. The approach follows Shallue and Vanderburg (2018); this is an independent, much smaller
            re-implementation, and it has not discovered any planet.
          </p>}>
          <PipelineStages />
        </Section>

        <Section id="cnn" eyebrow="03 · The model" title="Inside the 1D CNN"
          intro={<p>Choose a block to see what it does, its output shape and how many parameters it learns.</p>}>
          <CnnExplorer />
        </Section>

        <Section id="dataset" eyebrow="04 · Data" title="The Kepler dataset">
          <div className="grid gap-8 lg:grid-cols-2">
            <div className="space-y-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
              <p>
                The starting point is the Kaggle dataset <span className="data text-foreground">arashnic/exoplanets</span>:
                the Kepler Objects of Interest catalog. It lists each candidate signal with its period, timing and
                its disposition, but it contains no light curves.
              </p>
              <p>
                The brightness measurements themselves were fetched from NASA&apos;s MAST archive for a sample of the
                catalog&apos;s stars. Labels come from the catalog, unchanged. Unresolved candidates are never used
                for training or scoring the model.
              </p>
            </div>
            <LiveDatasetFacts />
          </div>
        </Section>

        <Section id="questions" eyebrow="05 · Questions" title="What the score means, and what it does not">
          <dl className="grid gap-x-12 gap-y-8 border-t border-border pt-8 md:grid-cols-2">
            {FAQ.map(({ q, a }) => (
              <div key={q}>
                <dt className="font-medium text-foreground">{q}</dt>
                <dd className="mt-2 leading-relaxed text-muted-foreground">{a}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section id="explore" eyebrow="06 · Instruments" title="Explore the observatory">
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {NAV_ITEMS.map(({ href, label, description, icon: Icon }) => (
              <li key={href}>
                <Link href={href} className="glass group flex h-full flex-col gap-3 rounded-2xl p-4 hover:text-foreground">
                  <Icon className="size-5 text-muted-foreground transition-colors group-hover:text-star" aria-hidden="true" />
                  <span>
                    <span className="block font-medium">{label}</span>
                    <span className="mt-0.5 block text-sm text-muted-foreground">{description}</span>
                  </span>
                  <ArrowRight className="mt-auto size-4 text-muted-foreground transition-transform group-hover:translate-x-1" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto w-full max-w-7xl px-5 pt-16 pb-8 sm:px-8 sm:pt-24">
          <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-end">
            <h2 className="max-w-xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Score a Kepler signal now</h2>
            <Link href="/observatory/detect" className={buttonVariants({ size: "lg" })}>
              Classify a signal <ArrowRight aria-hidden="true" />
            </Link>
          </div>
          <p aria-hidden="true" className="mt-14 select-none text-[clamp(4rem,17vw,15rem)] leading-[0.8] font-semibold tracking-[-0.06em] text-foreground/90">
            ExoScope
          </p>
          <p className="mt-10 border-t border-border pt-6 text-xs leading-relaxed text-muted-foreground">
            Catalog: Kaggle arashnic/exoplanets (NASA Exoplanet Archive). Light curves: NASA Kepler mission via MAST.
            Not affiliated with NASA.
          </p>
        </div>
      </footer>
    </>
  );
}
