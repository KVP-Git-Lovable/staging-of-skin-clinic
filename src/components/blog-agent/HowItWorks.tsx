import steps from "@/assets/blog-agent/how-it-works.gif";

/** The three steps of using the Blog Agent, left to right. The active step lights up in turn. Shown at 60% of the full width (so 60% of the height too) on wider screens. */
export default function HowItWorks() {
  return (
    <div className="w-full overflow-x-auto rounded-md border bg-muted/30 md:w-[60%]" data-testid="how-it-works">
      <img
        src={steps}
        alt="How to use the Blog Agent, in three steps from left to right. Step 1: click on Blog Agent. Step 2: wait for the blog preview. Step 3: finalize, deploy and publish."
        className="block h-auto w-full min-w-[640px] md:min-w-0"
        width={1650}
        height={382}
        loading="lazy"
      />
    </div>
  );
}
