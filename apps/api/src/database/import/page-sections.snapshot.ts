/*
 * One-time snapshot of the page copy that was written inside the website's
 * page files (apps/web/app/(site)/**, lib/content.ts) before Phase 8. The
 * section import turns it into `page_section` rows; afterwards the copy is
 * edited in the admin panel.
 *
 * Image fields hold a key of PAGE_IMAGES; the import replaces each key with a
 * media asset id (reusing the asset with the same URL, or creating it).
 * Text may use the placeholders the website fills in: {company},
 * {categoryCount}, {categoryCountWord} and {mdName}.
 */

const unsplash = (id: string) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&q=80`;

/** Images used by page sections: key → URL and default description. */
export const PAGE_IMAGES: Record<string, { url: string; alt: string }> = {
  factoryFloor: { url: unsplash('1741176505800-caaa3a52631a'), alt: 'Garment workers on a production floor' },
  sewingWoman: { url: unsplash('1673201229733-69d19c5c4a87'), alt: 'Garment technician sewing a sample' },
  sewingMan: { url: unsplash('1768746350424-ee28a364dcf5'), alt: 'Operator stitching garments on an industrial machine' },
  sewingFactory: { url: unsplash('1772351721310-0aa6b2d5ee49'), alt: 'Machine operator at work in a garment factory' },
  fabricSorting: { url: unsplash('1741176506261-73218298e4d8'), alt: 'Textile workers sorting fabric panels' },
  looms: { url: unsplash('1758269664127-1f744a56e06c'), alt: 'Industrial looms weaving fabric' },
  spools: { url: unsplash('1783070610671-1cc98dffba42'), alt: 'Thread cones on an industrial sewing machine' },
  embroidery: { url: unsplash('1772351721253-1008627c8c50'), alt: 'Industrial multi-head embroidery machine' },
  assemblyLine: { url: unsplash('1589793463357-5fb813435467'), alt: 'Garment assembly line' },
  textileMachinery: { url: unsplash('1610891015188-5369212db097'), alt: 'Industrial textile machinery' },
  pinCushion: { url: unsplash('1528578577235-b963df6db908'), alt: 'Sewing pins and tools at a sampling table' },
  folding: { url: unsplash('1567113463300-102a7eb3cb26'), alt: 'Inspector folding and checking finished garments' },
  port: { url: unsplash('1494412574643-ff11b0a5c1c3'), alt: 'Container port with cargo ready for export' },
  whiteTextile: { url: unsplash('1534639077088-d702bcf685e7'), alt: 'White textile' },
  threadSpools: { url: unsplash('1517146783983-418c681b56c5'), alt: 'Assorted colour thread spools' },
  fabricRolls: { url: unsplash('1771098403201-8d0d32e2a062'), alt: 'Fabric rolls in a textile warehouse' },
  fabricMarket: { url: unsplash('1776539788649-365595327e68'), alt: 'Fabric market' },
  foldedCloth: { url: unsplash('1705248382836-3618e25706d0'), alt: 'Stack of folded blue and green fabric' },
  clothShelf: { url: unsplash('1640767760729-7bfb6ce43ad4'), alt: 'Colourful fabrics folded on shelves' },
  teesFolded: { url: unsplash('1562157873-818bc0726f68'), alt: 'Folded T-shirts' },
  teesRack: { url: unsplash('1489987707025-afc232f7ea0f'), alt: 'T-shirts on a rack' },
  hoodiesRack: { url: unsplash('1604644401890-0bd678c83788'), alt: 'Hoodies on a rack' },
  denimStack: { url: unsplash('1604176354204-9268737828e4'), alt: 'Folded premium denim' },
  jeansStacks: { url: unsplash('1565084888279-aca607ecce0c'), alt: 'Stacks of jeans' },
  shirtsTable: { url: unsplash('1602810318383-e386cc2a3ccf'), alt: 'Folded woven shirts on a table' },
  shirtFormal: { url: unsplash('1620012253295-c15cc3e65df4'), alt: 'Business poplin shirt' },
  foldedBlack: { url: unsplash('1618354691373-d851c5c3a990'), alt: 'Folded black T-shirt with logo' },
  rackStudio: { url: unsplash('1445205170230-053b83016050'), alt: 'Fashion collection on a studio rail' },
  rackShowroom: { url: unsplash('1567401893414-76b7b1e5a7a5'), alt: 'Clothing rail in a showroom' },
};

export interface SectionSnapshot {
  key: string;
  type: string;
  data: Record<string, unknown>;
}

const hero = (data: Record<string, unknown>): SectionSnapshot => ({
  key: 'hero',
  type: 'hero',
  data: { variant: 'page', ...data },
});

const inquiryBanner = (image: string, extra: Record<string, unknown> = {}): SectionSnapshot => ({
  key: 'inquiry',
  type: 'cta',
  data: {
    kicker: 'Start a partnership',
    title: "Let's build your next collection together.",
    accent: ['together', 'next'],
    description:
      'Share your tech pack, target price and quantities. Our team replies within one business day with costing, factory recommendations and a sampling plan.',
    image,
    ...extra,
  },
});

const VISION =
  'To be the most trusted sourcing partner for international fashion brands in South Asia — known for consistent quality, responsible production and the kind of transparency that turns suppliers into partners.';

/** Sections per page slug, in display order. */
export const PAGE_SECTIONS: Record<string, SectionSnapshot[]> = {
  home: [
    {
      key: 'hero',
      type: 'hero',
      data: {
        variant: 'home',
        eyebrow: 'Garments Buying House · Dhaka, Bangladesh',
        title: "Crafting apparel for the world's leading brands.",
        accent: ['apparel', 'brands.'],
        description:
          '{company} is your reliable sourcing partner in Bangladesh — connecting international brands, retailers and importers with audited factories, expert product development and uncompromising quality assurance.',
        slides: [
          { image: 'factoryFloor', alt: 'Garment workers on a production floor' },
          { image: 'rackStudio', alt: 'Fashion collection on a studio rail' },
          { image: 'fabricRolls', alt: 'Fabric rolls in a textile warehouse' },
          { image: 'denimStack', alt: 'Folded premium denim' },
        ],
        actions: [
          { label: 'Request a quotation', href: '/contact?type=quotation', style: 'primary' },
          { label: 'Explore collections', href: '/products', style: 'secondary' },
        ],
        scrollCue: true,
      },
    },
    {
      key: 'commitments',
      type: 'marquee',
      data: {
        label: 'Our commitments',
        source: 'custom',
        items: [
          'Reliable Apparel Sourcing Partner',
          'Quality-Driven Manufacturing',
          'Custom Apparel Development',
          'Ethical & Responsible Production',
          'Consistent Quality Assurance',
          'Transparent Communication',
          'Long-Term Business Partnerships',
        ],
      },
    },
    {
      key: 'overview',
      type: 'split',
      data: {
        kicker: 'Who we are',
        title: 'A global sourcing partner, rooted in Bangladesh.',
        accent: ['global', 'Bangladesh.'],
        paragraphs: [
          "Bangladesh is one of the world's largest and most capable apparel manufacturing hubs. {company} gives international buyers a direct, transparent route into that strength — with our own merchandisers, technicians and quality teams managing every step on your behalf.",
          'From fashion-forward collections to high-volume basics, we coordinate design, fabric, sampling, production, compliance and shipment, so you can focus on building your brand.',
        ],
        image: 'sewingWoman',
        imageAlt: 'Skilled garment technician sewing a sample at a partner factory',
        badgeStyle: 'card',
        badgeValue: '{categoryCount}',
        badgeText: 'Apparel categories developed and produced under one roof of expertise.',
        listSource: 'values',
        listStyle: 'checks',
        ctaLabel: 'Discover our story',
        ctaHref: '/about',
      },
    },
    {
      key: 'collections',
      type: 'category_grid',
      data: {
        kicker: 'Featured collections',
        title: 'Every category your customers wear.',
        accent: ['Every', 'wear.'],
        description:
          'Knit, woven, denim, sweater and outerwear expertise for menswear, womenswear and kidswear — developed to your specifications.',
        layout: 'featured',
        limit: 10,
        ctaLabel: 'View all collections',
        ctaHref: '/products',
        ctaStyle: 'primary',
        background: 'surface',
      },
    },
    {
      key: 'design',
      type: 'showcase',
      data: {
        kicker: 'Design & product development',
        title: 'From first sketch to finished sample.',
        accent: ['sketch', 'sample.'],
        description:
          'Our in-house design and development team turns ideas into commercial, manufacturable garments — quickly and precisely.',
        ctaLabel: 'Custom design services',
        ctaHref: '/custom-design',
        stages: [
          {
            title: 'Concept & design',
            body: 'Trend research, mood boards and flat sketches shaped around your brand, customer and price architecture.',
            image: 'rackStudio',
            alt: 'Curated rail of fashion garments in a design studio',
          },
          {
            title: 'Fabric & trims',
            body: 'Hand-feel swatches, lab dips and trim cards from certified mills — conventional, organic and recycled.',
            image: 'fabricRolls',
            alt: 'Rolls of patterned fabric in a textile warehouse',
          },
          {
            title: 'Pattern & sampling',
            body: 'Pattern development, proto and fit samples in 7–10 days, refined through detailed fit comments.',
            image: 'pinCushion',
            alt: 'Pin cushion and sewing tools used in sample making',
          },
          {
            title: 'Embellishment',
            body: 'Print, embroidery, washes and finishes engineered for consistent results in bulk production.',
            image: 'embroidery',
            alt: 'Industrial multi-head embroidery machine with thread spools',
          },
        ],
      },
    },
    {
      key: 'capabilities',
      type: 'feature_list',
      data: {
        kicker: 'Manufacturing & sourcing',
        title: 'Specialist capability for every product.',
        accent: ['Specialist', 'product.'],
        description:
          'We place each programme in the factory best suited to it — knit composites, woven units, denim laundries, sweater plants and outerwear specialists.',
        source: 'capabilities',
        columns: '2',
        numbered: true,
        layout: 'side',
        ctaLabel: 'Manufacturing & quality',
        ctaHref: '/manufacturing',
      },
    },
    {
      key: 'quality',
      type: 'split',
      data: {
        kicker: 'Quality assurance & compliance',
        title: 'Quality is checked, not assumed.',
        accent: ['checked,'],
        image: 'folding',
        imageAlt: 'Quality inspector folding and checking finished garments',
        imageSide: 'right',
        background: 'muted',
        badgeStyle: 'pill',
        badgeText: 'AQL 2.5 final inspections',
        listSource: 'quality-steps',
        listStyle: 'numbered',
        listLimit: 5,
        certificationsCaption: 'Partner factories audited & certified against',
      },
    },
    {
      key: 'sustainability',
      type: 'pillars',
      data: {
        kicker: 'Sustainability & ethics',
        title: 'Responsible by design, transparent by default.',
        accent: ['Responsible', 'transparent'],
        layout: 'cards',
        limit: 3,
        ctaLabel: 'Our commitments',
        ctaHref: '/sustainability',
      },
    },
    {
      key: 'global',
      type: 'stats',
      data: {
        group: 'HEADLINE',
        variant: 'feature',
        kicker: 'Global reach',
        title: 'Trusted by buyers across five continents.',
        accent: ['five', 'continents.'],
        description:
          'We ship to brands, retailers and importers worldwide, with experience in the labelling, testing and logistics requirements of every major market.',
        image: 'port',
        showMarkets: true,
        closingText: 'Looking for a long-term partner for your sourcing office, private label or OEM programme?',
        ctaLabel: 'Global partnerships',
        ctaHref: '/partnerships',
        ctaStyle: 'primary',
      },
    },
    {
      key: 'factory',
      type: 'gallery',
      data: {
        kicker: 'Factory & production',
        title: 'Inside the factories we partner with.',
        accent: ['Inside'],
        description:
          'Modern, compliant production floors with skilled teams — monitored daily by our own production and quality staff.',
        align: 'center',
        layout: 'mosaic',
        images: [
          { image: 'factoryFloor', alt: 'Large garment production floor with sewing lines' },
          { image: 'spools', alt: 'Thread cones loaded on an industrial sewing machine' },
          { image: 'fabricSorting', alt: 'Textile workers sorting fabric panels' },
          { image: 'sewingMan', alt: 'Operator stitching garments on an industrial machine' },
          { image: 'looms', alt: 'Industrial looms weaving fabric' },
        ],
      },
    },
    {
      key: 'testimonials',
      type: 'testimonials',
      data: {
        kicker: 'Client feedback',
        title: 'What our partners say.',
        description: 'Long-term relationships with brands, retailers and importers are the true measure of our work.',
        variant: 'ink',
      },
    },
    inquiryBanner('rackShowroom'),
  ],

  about: [
    hero({
      eyebrow: 'About {company}',
      title: 'Built on trust. Driven by craft.',
      accent: ['trust.', 'craft.'],
      description:
        'We are a garments buying house helping international fashion brands, retailers and importers source quality apparel from Bangladesh — responsibly, transparently and on time.',
      slides: [{ image: 'assemblyLine', alt: '' }],
      breadcrumb: 'About Us',
    }),
    {
      key: 'story',
      type: 'split',
      data: {
        kicker: 'Company background',
        title: 'Your trusted team on the ground in Bangladesh.',
        accent: ['trusted'],
        paragraphs: [
          '{company} was founded to solve a problem every overseas buyer knows: finding a sourcing partner who combines factory access with genuine accountability.',
          'Headquartered in DOHS Baridhara, Dhaka, our team of merchandisers, product developers and quality specialists works alongside a curated network of partner factories. We manage the details — costing, materials, sampling, production follow-up, inspection and shipping — so our clients receive the right product, at the right quality, at the right time.',
        ],
        image: 'shirtsTable',
        imageAlt: 'Folded woven shirts prepared for buyer approval',
      },
    },
    {
      key: 'journey',
      type: 'numbered_cards',
      data: {
        kicker: 'Our journey',
        title: 'Growing with our partners.',
        accent: ['Growing'],
        style: 'joined',
        background: 'surface',
        items: [
          {
            title: 'Founded in Dhaka',
            body: 'Established with a clear purpose: give international buyers an honest, accountable partner on the ground in Bangladesh.',
          },
          {
            title: 'Building the network',
            body: 'Partnerships with specialist knit, woven, denim, sweater and outerwear factories, each vetted for capability and compliance.',
          },
          {
            title: 'Design & development studio',
            body: 'An in-house team for concept design, pattern development and fast sampling to support brands from idea to bulk.',
          },
          {
            title: 'Global programmes',
            body: 'Serving brands, retailers and importers across Europe, North America, Asia-Pacific and the Middle East.',
          },
        ],
      },
    },
    {
      key: 'mission',
      type: 'statement_cards',
      data: {
        items: [
          {
            icon: 'target',
            label: 'Our mission',
            text: 'To make apparel sourcing from Bangladesh simple, reliable and responsible — delivering consistent quality and complete transparency to every client we serve.',
          },
          { icon: 'eye', label: 'Our vision', text: VISION },
        ],
      },
    },
    {
      key: 'values',
      type: 'feature_list',
      data: {
        kicker: 'Our values',
        title: 'The principles behind every order.',
        accent: ['principles'],
        align: 'center',
        source: 'values',
        columns: '4',
      },
    },
    {
      key: 'philosophy',
      type: 'principles',
      data: {
        kicker: 'Philosophy & leadership',
        title: 'Partnership over transactions.',
        accent: ['Partnership'],
        description:
          'Led by Managing Director {mdName}, our leadership stays close to production and to our clients — making decisions with the long-term relationship in mind.',
        items: [
          'We are an extension of your sourcing team — not a middleman.',
          'We recommend what is right for your product, even when it is not the easiest option.',
          'We measure ourselves by repeat orders, not single shipments.',
        ],
        ctaLabel: 'Message from the MD',
        ctaHref: '/managing-director',
        ctaStyle: 'primary',
      },
    },
    {
      key: 'why_us',
      type: 'feature_list',
      data: {
        kicker: 'Why international brands choose us',
        title: 'Six reasons buyers stay with MetaMax.',
        accent: ['stay'],
        source: 'custom',
        items: [
          {
            icon: 'users',
            title: 'Your team in Bangladesh',
            body: 'Merchandisers, technicians and QA specialists on the ground, working in your time zone when it matters.',
          },
          {
            icon: 'factory',
            title: 'Vetted factory network',
            body: 'Specialist partners for knit, woven, denim, sweater and outerwear — matched to each order.',
          },
          {
            icon: 'badge-check',
            title: 'Quality you can verify',
            body: 'Documented inspections at every stage, with photo reports and AQL results shared with you.',
          },
          {
            icon: 'globe',
            title: 'Export-ready expertise',
            body: 'Experience with retail compliance, labelling, testing and logistics for major global markets.',
          },
          {
            icon: 'target',
            title: 'Competitive, honest pricing',
            body: 'Open-book costing and smart value engineering without cutting corners.',
          },
          {
            icon: 'compass',
            title: 'Design-led thinking',
            body: 'We bring ideas to the table — fabrics, finishes and styles that elevate your range.',
          },
        ],
        statsPanel: 'HEADLINE',
      },
    },
    inquiryBanner('fabricMarket'),
  ],

  'managing-director': [
    {
      key: 'profile',
      type: 'md_profile',
      data: {
        eyebrow: 'Managing Director',
        intro:
          "As Managing Director, {mdName} leads {company}'s strategy, client partnerships and production standards — personally overseeing relationships with international buyers and the factory network that serves them.",
        badgeLabel: 'Leadership',
      },
    },
    {
      key: 'message',
      type: 'md_message',
      data: {
        headline: '“Every garment we ship carries our name and your reputation. We treat both with the same care.”',
        paragraphs: [
          'When international brands look to Bangladesh, they are looking for more than capacity. They need a partner who understands their customers, respects their standards and communicates with complete honesty. That is the partner MetaMax Fashions was built to be.',
          'Our role is to make sourcing simple for our clients. We bring the right factories, materials and people together, and we stay accountable from the first sketch to the final shipment. When something is not right, we say so early — and we fix it.',
          "Bangladesh's apparel industry has transformed itself into one of the safest and most capable manufacturing bases in the world. Our commitment is to help our partners benefit from that progress while pushing further on quality, sustainability and fair treatment of every worker in our supply chain.",
          'I personally invite you to visit us in Dhaka, meet our team and see our partner factories. I am confident you will find a company that is ready to grow with you for many seasons to come.',
        ],
      },
    },
    {
      key: 'vision',
      type: 'statement',
      data: {
        kicker: 'Vision for international sourcing',
        title: 'Where we are going, together.',
        accent: ['together.'],
        text: VISION,
      },
    },
    {
      key: 'philosophy',
      type: 'numbered_cards',
      data: {
        kicker: 'Leadership philosophy',
        title: 'Four principles that guide every decision.',
        accent: ['principles'],
        align: 'center',
        style: 'cards',
        items: [
          { title: 'Integrity first', body: 'Commitments are only made when they can be kept.' },
          { title: 'Close to the floor', body: 'Leadership stays involved in production, not just meetings.' },
          { title: 'People make quality', body: 'Investing in skilled, respected teams creates better garments.' },
          { title: 'Think in seasons, not orders', body: 'Every decision is made with the long-term partnership in mind.' },
        ],
      },
    },
    inquiryBanner('sewingFactory', {
      title: 'Meet our team in Dhaka — or online.',
      description:
        'Schedule a video meeting or a visit to our office and partner factories. We will tailor the agenda to your product categories.',
    }),
  ],

  services: [
    hero({
      eyebrow: 'Our services',
      title: 'One partner. Every step of your supply chain.',
      accent: ['One', 'Every'],
      description:
        'From the first design conversation to the container leaving Chattogram, we manage the details so your collections arrive right, first time.',
      slides: [{ image: 'sewingMan', alt: '' }],
      breadcrumb: 'Services',
      jumpLinks: 'services',
    }),
    { key: 'services', type: 'service_list', data: {} },
    {
      key: 'process',
      type: 'steps',
      data: {
        kicker: 'How we work',
        title: 'A clear process from inquiry to delivery.',
        accent: ['clear'],
        style: 'dark',
        ctaLabel: 'Start with an inquiry',
        ctaHref: '/contact?type=quotation',
        ctaStyle: 'primary',
      },
    },
    inquiryBanner('port', { title: 'Ready to streamline your next production?' }),
  ],

  products: [
    hero({
      eyebrow: 'Products & apparel collections',
      title: '{categoryCountWord} categories. Endless possibilities.',
      accent: ['{categoryCountWord}', 'Endless'],
      description:
        'A snapshot of the styles we develop and produce for international brands. Every programme is customised — fabric, fit, colour, trims and packaging.',
      slides: [{ image: 'rackShowroom', alt: '' }],
      breadcrumb: 'Collections',
    }),
    // Category cards only: each card opens its category page, where the styles are listed.
    // (The "style_gallery" section type stays available in Admin → Pages for other uses.)
    {
      key: 'categories',
      type: 'category_grid',
      data: {
        kicker: 'All collections',
        title: 'Explore each category in depth.',
        accent: ['depth.'],
        description: 'Fabrics, finishes, minimum order quantities and lead times for every product family.',
        layout: 'all',
        background: 'surface',
      },
    },
    inquiryBanner('teesRack', { title: "Can't see your product? We probably make it." }),
  ],

  'custom-design': [
    hero({
      eyebrow: 'Custom design & development',
      title: 'Your vision, engineered for production.',
      accent: ['vision,'],
      description:
        'Whether you arrive with a finished tech pack or a single reference image, our designers and technicians develop garments that look right, fit right and produce right.',
      slides: [{ image: 'rackStudio', alt: '' }],
      breadcrumb: 'Design & Development',
    }),
    {
      key: 'studio',
      type: 'split',
      data: {
        kicker: 'Design studio',
        title: 'Creative ideas, commercially grounded.',
        accent: ['Creative'],
        paragraphs: [
          'Great collections balance creativity with cost, timing and manufacturability. Our development team works from concept boards through to approved pre-production samples, flagging risks early and suggesting smarter alternatives where they add value.',
        ],
        image: 'pinCushion',
        imageAlt: 'Sewing pins and tools at a sampling table',
        facts: [
          { value: '7–10', label: 'days for proto samples' },
          { value: '3', label: 'fit rounds on average' },
          { value: '100%', label: 'tech-pack documented' },
        ],
      },
    },
    {
      key: 'what_we_develop',
      type: 'feature_list',
      data: {
        kicker: 'What we develop',
        title: 'Nine ways we bring your collection to life.',
        accent: ['life.'],
        align: 'center',
        source: 'custom',
        numbered: true,
        background: 'surface',
        items: [
          {
            icon: 'pen-tool',
            title: 'Custom apparel design',
            body: 'Original designs developed around your brand identity, target customer and price architecture.',
          },
          {
            icon: 'compass',
            title: 'Fashion concept development',
            body: 'Trend direction, mood boards and capsule concepts translated into commercial ranges.',
          },
          {
            icon: 'swatch-book',
            title: 'Fabric & material selection',
            body: 'Curated fabric options with hand-feel swatches, test reports and sustainability credentials.',
          },
          {
            icon: 'palette',
            title: 'Colour customisation',
            body: 'Pantone-matched lab dips, yarn-dyed palettes and colour-fastness verified for your market.',
          },
          {
            icon: 'sparkles',
            title: 'Print, embroidery & embellishment',
            body: 'Screen, digital, puff and foil prints; flat, 3D and chenille embroidery; beading and applique.',
          },
          {
            icon: 'ruler',
            title: 'Custom sizing & specifications',
            body: "Graded size charts, fit blocks and tolerances engineered to your customers' body profiles.",
          },
          {
            icon: 'file-text',
            title: 'Tech packs & design development',
            body: 'Complete tech packs with flats, BOM, construction details and measurement specs.',
          },
          {
            icon: 'shirt',
            title: 'Sampling & prototype presentation',
            body: 'Physical or virtual sample presentations with fit comments and improvement suggestions.',
          },
          {
            icon: 'boxes',
            title: 'Private-label & OEM solutions',
            body: 'Your brand, your labels, your packaging — produced end-to-end under your name.',
          },
        ],
      },
    },
    {
      key: 'colour',
      type: 'palette',
      data: {
        kicker: 'Colour & material',
        title: 'Matched to the Pantone, tested to the standard.',
        accent: ['Pantone,'],
        description:
          'Lab dips, strike-offs and yarn-dyed blankets are developed against your references and approved under standard light sources before bulk.',
        colours: [
          { name: 'Ecru', hex: '#efe6d4' },
          { name: 'Sand', hex: '#d7c3a1' },
          { name: 'Terracotta', hex: '#b4643f' },
          { name: 'Olive', hex: '#6b6b3e' },
          { name: 'Indigo', hex: '#2e3a5c' },
          { name: 'Ink', hex: '#16191f' },
        ],
        images: [
          { image: 'threadSpools', alt: 'Assorted colour thread spools' },
          { image: 'clothShelf', alt: 'Colourful fabrics folded on shelves' },
          { image: 'foldedCloth', alt: 'Stack of folded blue and green fabric' },
        ],
      },
    },
    {
      key: 'tech_packs',
      type: 'split',
      data: {
        kicker: 'Tech packs & specifications',
        title: 'Every detail documented.',
        accent: ['documented.'],
        description:
          'No tech pack? No problem. We build complete, factory-ready documentation so every unit is made exactly as approved.',
        image: 'shirtFormal',
        imageAlt: 'Finished shirt developed from a detailed tech pack',
        imageSide: 'right',
        listSource: 'custom',
        listStyle: 'check-cards',
        listItems: [
          { title: 'Front, back & detail flats' },
          { title: 'Bill of materials (fabric, trims, labels)' },
          { title: 'Construction & stitch specifications' },
          { title: 'Graded measurement charts & tolerances' },
          { title: 'Artwork, colourways & placement guides' },
          { title: 'Packaging & labelling instructions' },
        ],
      },
    },
    {
      key: 'private_label',
      type: 'gallery',
      data: {
        kicker: 'Private label & OEM',
        title: 'Your brand, manufactured end-to-end.',
        accent: ['Your', 'brand,'],
        description:
          'Custom woven labels, hangtags, printed packaging and barcodes — produced to your brand guidelines and retailer compliance requirements.',
        layout: 'triptych',
        background: 'muted',
        images: [
          { image: 'teesFolded', alt: '' },
          { image: 'foldedBlack', alt: '' },
          { image: 'hoodiesRack', alt: '' },
        ],
        actions: [
          { label: 'Request a sample', href: '/contact?type=sample', style: 'primary' },
          { label: 'Browse collections', href: '/products', style: 'secondary' },
        ],
      },
    },
    inquiryBanner('embroidery', { title: "Have a design in mind? Let's develop it." }),
  ],

  manufacturing: [
    hero({
      eyebrow: 'Manufacturing & quality',
      title: 'Scale you can rely on. Quality you can verify.',
      accent: ['rely', 'verify.'],
      description: 'A curated network of specialist factories, monitored daily by our own production and quality teams.',
      slides: [{ image: 'factoryFloor', alt: '' }],
      breadcrumb: 'Manufacturing & Quality',
    }),
    { key: 'capacity', type: 'stats', data: { group: 'CAPACITY', variant: 'band' } },
    {
      key: 'capabilities',
      type: 'feature_list',
      data: {
        kicker: 'Manufacturing capabilities',
        title: 'Specialists for every product family.',
        accent: ['Specialists'],
        description:
          "We don't push every order through one factory. Each programme is placed where the equipment, skills and compliance match the product.",
        source: 'capabilities',
      },
    },
    {
      key: 'network',
      type: 'region_list',
      data: {
        kicker: 'Factory network',
        title: "Bangladesh's key apparel clusters, covered.",
        accent: ['covered.'],
        regions: [
          { name: 'Gazipur', detail: 'Knit composites, fleece & activewear' },
          { name: 'Ashulia & Savar', detail: 'Woven shirting, bottoms & denim laundries' },
          { name: 'Narayanganj', detail: 'Knitwear, basics & kidswear' },
          { name: 'Chattogram EPZ', detail: 'Outerwear, sweaters & technical garments' },
        ],
        images: [
          { image: 'sewingFactory', alt: 'Machine operator at work in a garment factory' },
          { image: 'textileMachinery', alt: 'Industrial textile machinery' },
          { image: 'spools', alt: 'Thread cones on an industrial sewing machine' },
        ],
      },
    },
    {
      key: 'process',
      type: 'steps',
      data: {
        kicker: 'Production process',
        title: 'Controlled at every stage.',
        accent: ['Controlled'],
        align: 'center',
        style: 'grid',
      },
    },
    {
      key: 'inspection',
      type: 'split',
      data: {
        kicker: 'Quality inspection',
        title: 'Six checkpoints between fabric and freight.',
        accent: ['Six'],
        paragraphs: [
          'Our QA team works independently of production, with full photo reports and inspection results shared with you in real time.',
        ],
        image: 'folding',
        imageAlt: 'Inspector checking and folding finished garments',
        background: 'muted',
        listSource: 'quality-steps',
        listStyle: 'step-cards',
      },
    },
    {
      key: 'standards',
      type: 'certifications',
      data: {
        kicker: 'Certifications & compliance',
        title: 'Standards our partner factories work to.',
        accent: ['Standards'],
        description:
          'Certification scope varies by factory; we confirm the valid certificates for your specific programme during onboarding.',
      },
    },
    {
      key: 'ethics',
      type: 'feature_list',
      data: {
        kicker: 'Ethical manufacturing',
        title: 'People first, on every production floor.',
        accent: ['People'],
        source: 'custom',
        columns: '4',
        background: 'surface',
        items: [
          {
            icon: 'hard-hat',
            title: 'Building & fire safety',
            body: 'Partner factories maintain structural, electrical and fire-safety programmes aligned with RSC standards.',
          },
          {
            icon: 'users',
            title: 'Fair treatment',
            body: 'No forced or child labour, regulated working hours, written contracts and grievance mechanisms.',
          },
          {
            icon: 'scale',
            title: 'Fair wages',
            body: 'Legal minimum wages as a baseline, with overtime paid correctly and transparently documented.',
          },
          {
            icon: 'shield-check',
            title: 'Continuous auditing',
            body: 'Third-party audit reports reviewed before onboarding and tracked through corrective action plans.',
          },
        ],
      },
    },
    inquiryBanner('assemblyLine', { title: 'Book a factory visit or virtual audit.' }),
  ],

  sustainability: [
    hero({
      eyebrow: 'Sustainability',
      title: 'Fashion that respects people and planet.',
      accent: ['people', 'planet.'],
      description:
        'Responsibility is built into how we choose factories, materials and processes — so our clients can make sustainability claims with confidence.',
      slides: [{ image: 'whiteTextile', alt: '' }],
      breadcrumb: 'Sustainability',
    }),
    {
      key: 'approach',
      type: 'intro',
      data: {
        kicker: 'Our approach',
        title: 'Progress over promises.',
        accent: ['Progress'],
        paragraphs: [
          'The apparel industry has a significant environmental and social footprint. We believe sourcing partners have a responsibility to reduce it — practically, measurably and honestly.',
          'We help brands select certified materials, work with factories investing in cleaner production, and keep the documentation needed for traceability and regulatory requirements in key markets.',
        ],
      },
    },
    { key: 'pillars', type: 'pillars', data: { layout: 'alternating' } },
    {
      key: 'fabrics',
      type: 'materials',
      data: {
        kicker: 'Sustainable fabrics',
        title: 'Better materials, as standard options.',
        accent: ['Better'],
        items: [
          'Organic cotton',
          'Better Cotton',
          'Recycled polyester',
          'Recycled nylon',
          'Tencel™ lyocell',
          'LENZING™ ECOVERO™',
          'Linen',
          'Hemp blends',
          'Recycled cotton',
        ],
        facts: [
          { value: 'Low-water', label: 'Denim finishing via laser & ozone technology' },
          { value: 'ZDHC', label: 'MRSL-aligned chemical management at wet-processing partners' },
          { value: 'Certified', label: 'Organic & recycled materials with transaction certificates' },
          { value: 'Audited', label: 'Social compliance verified through recognised programmes' },
        ],
      },
    },
    inquiryBanner('fabricRolls', { title: 'Planning a more sustainable collection?' }),
  ],

  partnerships: [
    hero({
      eyebrow: 'Global partnerships',
      title: 'Long-term partners, across every market.',
      accent: ['Long-term', 'every'],
      description:
        'We work with fashion brands, retailers, wholesalers, importers and sourcing offices worldwide — building relationships measured in seasons, not shipments.',
      slides: [{ image: 'port', alt: '' }],
      breadcrumb: 'Global Partnerships',
    }),
    { key: 'markets', type: 'marquee', data: { label: 'Markets we serve', source: 'markets' } },
    {
      key: 'why_partner',
      type: 'feature_list',
      data: {
        kicker: 'Why partner with us',
        title: 'Built for international B2B collaboration.',
        accent: ['international'],
        source: 'custom',
        items: [
          {
            icon: 'users',
            title: 'International buyers & sourcing partners',
            body: 'We work with brands, retailers, wholesalers, importers and sourcing offices — as a direct partner or an extension of your team.',
          },
          {
            icon: 'globe',
            title: 'Global market experience',
            body: 'Product, labelling and testing requirements for Europe, the UK, North America, Australia, Japan and the Middle East.',
          },
          {
            icon: 'truck',
            title: 'Worldwide shipment coordination',
            body: 'Sea, air and sea-air solutions with trusted forwarders, from FOB Chattogram to DDP at your door.',
          },
          {
            icon: 'handshake',
            title: 'Long-term partnership approach',
            body: 'Season-on-season reviews, joint planning and continuous improvement — not one-off transactions.',
          },
          {
            icon: 'boxes',
            title: 'B2B collaboration opportunities',
            body: 'Private label, OEM programmes, capsule collaborations and agency partnerships for overseas offices.',
          },
        ],
      },
    },
    {
      key: 'market_experience',
      type: 'split',
      data: {
        kicker: 'Global market experience',
        title: 'We know the rules of your market.',
        accent: ['your'],
        paragraphs: [
          'Compliance, testing and labelling differ by destination. Our team prepares every order for the market it is going to.',
        ],
        image: 'port',
        imageAlt: 'Container port with cargo ready for export',
        background: 'muted',
        listSource: 'custom',
        listStyle: 'cards',
        listItems: [
          { title: 'Europe & UK', body: 'REACH-compliant chemistry, EU labelling and sustainability documentation.' },
          { title: 'North America', body: 'CPSIA for kidswear, FTC care labelling and retailer routing guides.' },
          {
            title: 'Asia-Pacific',
            body: 'Australian, Japanese and regional retail standards and fast sea-air options.',
          },
          {
            title: 'Middle East & Africa',
            body: 'Modest fashion, uniforms and wholesale programmes with flexible terms.',
          },
        ],
      },
    },
    {
      key: 'models',
      type: 'numbered_cards',
      data: {
        kicker: 'Ways to work together',
        title: 'Choose the partnership model that fits.',
        accent: ['fits.'],
        align: 'center',
        style: 'link-cards',
        items: [
          { title: 'Direct sourcing', body: 'We act as your buying house — sourcing, managing and shipping your orders.' },
          {
            title: 'Sourcing office extension',
            body: 'We support your existing team with local merchandising and QA capacity.',
          },
          { title: 'Private label & OEM', body: 'End-to-end development and production under your brand.' },
          {
            title: 'Agency partnership',
            body: 'Representation for overseas agents and trading companies sourcing from Bangladesh.',
          },
        ],
        linkLabel: 'Discuss this model',
        linkHref: '/contact?type=partnership',
      },
    },
    {
      key: 'partner_voices',
      type: 'testimonials',
      data: {
        title: 'Partners in their own words.',
        variant: 'night',
        statsGroup: 'HEADLINE',
        ctaLabel: 'Start a sourcing partnership',
        ctaHref: '/contact?type=partnership',
        ctaStyle: 'primary',
      },
    },
    inquiryBanner('jeansStacks'),
  ],

  contact: [
    hero({
      eyebrow: 'Contact & inquiry',
      title: "Let's talk about your next collection.",
      accent: ['next', 'collection.'],
      description:
        'Tell us what you are developing. Our team replies to every inquiry within one business day — with questions, costing or a sampling plan.',
      slides: [{ image: 'shirtsTable', alt: '' }],
      breadcrumb: 'Contact',
    }),
    {
      key: 'inquiry',
      type: 'contact_form',
      data: { title: 'Send an inquiry', note: 'All fields are required unless marked optional.' },
    },
    { key: 'map', type: 'map', data: {} },
  ],

  /*
   * Privacy policy (Phase 1 Q11): the page starts as a draft with headings
   * only. The wording must come from MetaMax Fashions; publish it in the
   * admin panel once the text is in.
   */
  privacy: [
    hero({
      eyebrow: 'Legal',
      title: 'Privacy policy',
      description: 'How {company} handles the personal details you share with us.',
      slides: [{ image: 'whiteTextile', alt: '' }],
      breadcrumb: 'Privacy policy',
    }),
    {
      key: 'policy',
      type: 'rich_text',
      data: {
        intro: ['[Text to be supplied by MetaMax Fashions before this page is published.]'],
        blocks: [
          { heading: 'Who we are', paragraphs: ['[To be supplied.]'] },
          { heading: 'What we collect', paragraphs: ['[To be supplied.]'] },
          { heading: 'Why we use it', paragraphs: ['[To be supplied.]'] },
          { heading: 'How long we keep it', paragraphs: ['[To be supplied.]'] },
          { heading: 'Your rights', paragraphs: ['[To be supplied.]'] },
          { heading: 'How to contact us', paragraphs: ['[To be supplied.]'] },
        ],
      },
    },
  ],
};

/** Pages that stay drafts after the import (their content is not final). */
export const DRAFT_PAGES = new Set(['privacy']);
