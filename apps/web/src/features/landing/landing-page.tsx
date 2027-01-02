import { Link } from "@tanstack/react-router";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Bud } from "@/features/look";
import { Hero } from "./hero";
import { Hill } from "./hill";
import { Reasons } from "./reasons";
import { bigButton } from "./styles";
import { Video } from "./video";

/** What visitors see before they sign in: who Bud is, and what the two of them will do together. */
export function LandingPage() {
  return (
    <div className="overflow-x-clip">
      <header className="sticky top-0 z-20 border-b bg-background/90 backdrop-blur">
        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Logo />
          <nav aria-label="Account" className="flex items-center gap-2">
            <Button asChild variant="ghost">
              <Link to="/sign-in">Log in</Link>
            </Button>
            <Button asChild>
              <Link to="/sign-up">Sign up</Link>
            </Button>
          </nav>
        </div>
      </header>
      <main>
        <Hero />
        <Video />
        <Reasons />
        <section className="relative pt-16 text-center">
          <h2 className="px-5 text-3xl font-extrabold tracking-tight text-balance sm:text-5xl">Bud starts as a sprout. So does everyone.</h2>
          <p className="mx-auto mt-4 mb-8 max-w-md px-5 text-lg text-muted-foreground">Answer your first question today and watch the two of you grow.</p>
          <Button asChild className={bigButton}>
            <Link to="/sign-up">Create your account</Link>
          </Button>
          <div className="relative mt-10">
            <Hill className="absolute inset-x-0 -bottom-px h-24 sm:h-32" />
            <Bud level={10} mood="cheering" outfits={["scarf", "glasses"]} className="relative mx-auto h-56 pb-8 sm:h-72" />
          </div>
        </section>
      </main>
      <footer className="bg-meadow px-5 pt-6 pb-10 text-center text-sm font-medium">BudLearn. Your buddy for smarter learning.</footer>
    </div>
  );
}
