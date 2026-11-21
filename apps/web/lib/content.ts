import {
  BadgeCheck,
  Boxes,
  Compass,
  Factory,
  FileText,
  Globe,
  Handshake,
  Palette,
  PenTool,
  Ruler,
  Shirt,
  Sparkles,
  SwatchBook,
  Target,
  Truck,
  Users,
  type LucideIcon,
} from "lucide-react";

/*
 * Page copy that is still written in code. Shared content (navigation,
 * settings, services, catalog, testimonials, stats, certifications, markets,
 * process and quality steps, capabilities, sustainability pillars, values,
 * team) now lives in the database and is edited in the admin panel; it is
 * read through lib/content/loaders.ts.
 *
 * What remains here belongs to single pages and moves into editable page
 * sections in Phase 8.
 */

type Item = { icon: LucideIcon; title: string; body: string };

/** Home page marquee. */
export const pillars = [
  "Reliable Apparel Sourcing Partner",
  "Quality-Driven Manufacturing",
  "Custom Apparel Development",
  "Ethical & Responsible Production",
  "Consistent Quality Assurance",
  "Transparent Communication",
  "Long-Term Business Partnerships",
];

/** About page: "Why international brands choose us". */
export const whyUs: Item[] = [
  { icon: Users, title: "Your team in Bangladesh", body: "Merchandisers, technicians and QA specialists on the ground, working in your time zone when it matters." },
  { icon: Factory, title: "Vetted factory network", body: "Specialist partners for knit, woven, denim, sweater and outerwear — matched to each order." },
  { icon: BadgeCheck, title: "Quality you can verify", body: "Documented inspections at every stage, with photo reports and AQL results shared with you." },
  { icon: Globe, title: "Export-ready expertise", body: "Experience with retail compliance, labelling, testing and logistics for major global markets." },
  { icon: Target, title: "Competitive, honest pricing", body: "Open-book costing and smart value engineering without cutting corners." },
  { icon: Compass, title: "Design-led thinking", body: "We bring ideas to the table — fabrics, finishes and styles that elevate your range." },
];

/** Custom design page services. */
export const customDesign: Item[] = [
  { icon: PenTool, title: "Custom apparel design", body: "Original designs developed around your brand identity, target customer and price architecture." },
  { icon: Compass, title: "Fashion concept development", body: "Trend direction, mood boards and capsule concepts translated into commercial ranges." },
  { icon: SwatchBook, title: "Fabric & material selection", body: "Curated fabric options with hand-feel swatches, test reports and sustainability credentials." },
  { icon: Palette, title: "Colour customisation", body: "Pantone-matched lab dips, yarn-dyed palettes and colour-fastness verified for your market." },
  { icon: Sparkles, title: "Print, embroidery & embellishment", body: "Screen, digital, puff and foil prints; flat, 3D and chenille embroidery; beading and applique." },
  { icon: Ruler, title: "Custom sizing & specifications", body: "Graded size charts, fit blocks and tolerances engineered to your customers' body profiles." },
  { icon: FileText, title: "Tech packs & design development", body: "Complete tech packs with flats, BOM, construction details and measurement specs." },
  { icon: Shirt, title: "Sampling & prototype presentation", body: "Physical or virtual sample presentations with fit comments and improvement suggestions." },
  { icon: Boxes, title: "Private-label & OEM solutions", body: "Your brand, your labels, your packaging — produced end-to-end under your name." },
];

/** Partnerships page: "Why partner with us". */
export const partnership: Item[] = [
  { icon: Users, title: "International buyers & sourcing partners", body: "We work with brands, retailers, wholesalers, importers and sourcing offices — as a direct partner or an extension of your team." },
  { icon: Globe, title: "Global market experience", body: "Product, labelling and testing requirements for Europe, the UK, North America, Australia, Japan and the Middle East." },
  { icon: Truck, title: "Worldwide shipment coordination", body: "Sea, air and sea-air solutions with trusted forwarders, from FOB Chattogram to DDP at your door." },
  { icon: Handshake, title: "Long-term partnership approach", body: "Season-on-season reviews, joint planning and continuous improvement — not one-off transactions." },
  { icon: Boxes, title: "B2B collaboration opportunities", body: "Private label, OEM programmes, capsule collaborations and agency partnerships for overseas offices." },
];

/** Managing Director page and About page: the leadership message. */
export const mdMessage = {
  headline: "“Every garment we ship carries our name and your reputation. We treat both with the same care.”",
  paragraphs: [
    "When international brands look to Bangladesh, they are looking for more than capacity. They need a partner who understands their customers, respects their standards and communicates with complete honesty. That is the partner MetaMax Fashions was built to be.",
    "Our role is to make sourcing simple for our clients. We bring the right factories, materials and people together, and we stay accountable from the first sketch to the final shipment. When something is not right, we say so early — and we fix it.",
    "Bangladesh's apparel industry has transformed itself into one of the safest and most capable manufacturing bases in the world. Our commitment is to help our partners benefit from that progress while pushing further on quality, sustainability and fair treatment of every worker in our supply chain.",
    "I personally invite you to visit us in Dhaka, meet our team and see our partner factories. I am confident you will find a company that is ready to grow with you for many seasons to come.",
  ],
  philosophy: [
    { title: "Integrity first", body: "Commitments are only made when they can be kept." },
    { title: "Close to the floor", body: "Leadership stays involved in production, not just meetings." },
    { title: "People make quality", body: "Investing in skilled, respected teams creates better garments." },
    { title: "Think in seasons, not orders", body: "Every decision is made with the long-term partnership in mind." },
  ],
  vision:
    "To be the most trusted sourcing partner for international fashion brands in South Asia — known for consistent quality, responsible production and the kind of transparency that turns suppliers into partners.",
};
