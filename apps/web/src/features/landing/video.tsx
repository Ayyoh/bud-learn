import { Play } from "lucide-react";
import { useState } from "react";
import { Bud } from "@/features/look";

/** The video only starts loading once someone wants to see it. */
export function Video() {
  const [playing, setPlaying] = useState(false);
  return (
    <section id="video" className="scroll-mt-16 bg-meadow px-5 pt-10 pb-20 sm:pb-28">
      <h2 className="text-center text-3xl font-extrabold tracking-tight text-balance sm:text-5xl">See what you two will get up to</h2>
      <p className="mt-3 mb-8 text-center text-lg">45 seconds, with sound.</p>
      <div className="mx-auto aspect-video max-w-5xl overflow-hidden rounded-2xl border-4 border-card bg-card shadow-xl">
        {playing ? (
          <video src="/budlearn.mp4" controls autoPlay playsInline aria-label="BudLearn in 45 seconds" className="size-full bg-black" />
        ) : (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            className="group relative flex size-full cursor-pointer items-end justify-center gap-3 overflow-hidden outline-none sm:gap-8 focus-visible:ring-4 focus-visible:ring-ring focus-visible:ring-inset"
          >
            <Bud level={6} mood="happy" outfits={["headphones"]} className="h-3/4 shrink-0 translate-y-[6%] transition-transform duration-300 group-hover:translate-y-[2%]" />
            <span className="flex items-center gap-2.5 self-center rounded-full bg-primary py-3 pr-5 pl-4 font-semibold whitespace-nowrap text-primary-foreground shadow-lg transition-transform group-hover:scale-105 sm:py-4 sm:pr-8 sm:pl-7 sm:text-lg">
              <Play aria-hidden className="size-5 fill-current" />
              Play the video
            </span>
          </button>
        )}
      </div>
    </section>
  );
}
