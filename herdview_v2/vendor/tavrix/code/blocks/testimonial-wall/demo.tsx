import { TestimonialWall, type Testimonial } from ".";
import "./demo.css";

const items: Testimonial[] = [
  { name: "Lena Hartmann", role: "Design Lead", company: "Fieldnote", quote: "We replaced three half-finished internal kits with it in a sprint. Our product finally looks like one product.", rating: 5 },
  { name: "Jonas Weber", role: "Staff Engineer", company: "Ledgerline", quote: "The motion is the part nobody notices – which is exactly the point.", rating: 5 },
  { name: "Priya Raman", role: "Frontend Engineer", company: "Tidepool Health", quote: "I opened the date range picker expecting to fix the keyboard handling. There was nothing to fix. Focus, arrows, Escape, screen reader labels – all there, and it still felt light." },
  { name: "Mara Lindqvist", role: "Product Designer", company: "Kitewise", quote: "Copy, paste, ship. Then actually read the code and learn something.", rating: 5 },
  { name: "Daniel Okafor", role: "Head of Design", company: "Northpeak", quote: "Our designers stopped redlining spacing in reviews. The defaults are calm and consistent, and dark mode just works without a second pass." },
  { name: "Noah Fischer", role: "Tech Lead", company: "Parcelwise", quote: "Every component is one file with no dependencies. Our bundle audit took five minutes.", verified: true },
  { name: "Camille Roux", role: "Design Engineer", company: "Sundial", quote: "It feels like it was built by people who care about the last 5%." },
  { name: "Sofia Marino", role: "Product Manager", company: "Brightloop", quote: "We shipped a new onboarding flow in two days. The dropzone and the command menu alone saved us a week of polish – the empty states and the little transitions were already better than what we had planned." },
  { name: "Elif Demir", role: "Brand Designer", company: "Harbor Studio", quote: "Finally a library that doesn't look like every other AI-generated dashboard." },
  { name: "Theo Brandt", role: "Mobile Engineer", company: "Copperleaf", quote: "The phone layouts are the real surprise. Everything holds up at 320 pixels, which I can't say about our own app." },
  { name: "Marcus Lee", role: "Accessibility Lead", company: "Quillstack", quote: "Accessible by default, without me having to argue for it in planning." },
  { name: "Hana Sato", role: "Principal Designer", company: "Plainview", quote: "I use it as a reference as much as a library. When a junior asks how a height animation should feel, I just send them the source." },
];

export default function TestimonialWallDemo() {
  return (
    <section className="testimonial-wall-demo">
      <header>
        <p>Testimonials</p>
        <h2>Loved by product teams</h2>
      </header>
      <TestimonialWall items={items} label="What product teams say" />
    </section>
  );
}
