export const guides = [
  {
    path: "best/phones-under-15000",
    title: "How to choose a phone under ₹15,000",
    query: "5G smartphones under 15000 128GB",
    intro:
      "Start with a hard checkout limit. A ₹14,499 phone with a ₹699 charger costs ₹15,198 before delivery. Reserve the accessory budget before you filter prices.",
    steps: [
      [
        "Daily use",
        "For messaging and calls, compare call quality, legibility outdoors and service coverage in your PIN code. Test the speaker with a familiar voice recording.",
      ],
      [
        "Photos and apps",
        "Open the camera, maps and a browser together. Switch back to the first app. If it reloads, try the higher RAM option. Compare physical RAM separately from virtual expansion.",
      ],
      [
        "The shortlist",
        "Start with Galaxy M06 5G, Galaxy F06 5G and Redmi 14C 5G listings. Match storage and warranty, then remove any option above budget. These are candidates, not verified prices.",
      ],
    ],
  },
  {
    path: "best/laptops-under-50000",
    title: "Choosing a laptop under ₹50,000",
    query: "laptop 16GB RAM 512GB SSD under 50000",
    intro:
      "A student carrying a laptop every day and someone editing photos at a desk need different machines. Pick a workload before comparing processor badges.",
    steps: [
      [
        "College and commuting",
        "Compare weight including the charger, webcam quality and battery tests under video calls. Check whether a required office licence is a trial.",
      ],
      [
        "Coding and multitasking",
        "Start with 16 GB of RAM and a 512 GB SSD. Compare the complete processor model and check whether storage can be replaced. Look up the exact SKU in the manufacturer’s service manual.",
      ],
      [
        "Keep a budget reserve",
        "A ₹47,900 listing plus a ₹2,500 memory upgrade exceeds ₹50,000. Compare ready-to-use models against the full upgrade cost including installation.",
      ],
    ],
  },
  {
    path: "best/ac-for-150-sq-ft",
    title: "Choosing an AC for a 150 sq ft room",
    query: "1.5 ton inverter split AC",
    intro:
      "Measure the room first. A 10 by 15 foot bedroom and a 12.5 by 12 foot office have the same floor area but can need different cooling.",
    steps: [
      [
        "Estimate the load",
        "Use 1.5 ton models as a comparison starting point. Ask the installer to assess ceiling height, top-floor exposure, windows, occupancy and local climate before selecting capacity.",
      ],
      [
        "Compare installation quotes",
        "Ask each seller to itemise piping, brackets, drainage, installation and any electrical work. Compare the installed amount plus maintenance.",
      ],
      [
        "Check running costs",
        "Compare annual kWh on labels from the same rating period. A difference of 150 kWh at ₹8 per unit is ₹1,200 per year. An extra ₹4,800 would take four years to recover under those assumptions.",
      ],
    ],
  },
  {
    path: "compare/amazon-vs-flipkart",
    title: "Amazon vs Flipkart",
    query: "Samsung Galaxy M06 5G 4GB 128GB",
    intro:
      "Compare the same model, seller warranty and delivery PIN code in both carts. The better deal can change with your card and delivery date.",
    steps: [
      [
        "Normalise the basket",
        "Set quantity to one, remove optional protection, and record shipping and platform fees. Compare without an exchange first.",
      ],
      [
        "Test the offer",
        "For example, ₹19,999 with ₹1,000 off and ₹99 fees costs ₹19,098. A second listing at ₹19,049 delivered wins by ₹49.",
      ],
      [
        "Resolve a close result",
        "Check replacement windows, service-centre requirements and delivery dates. Save a copy of the seller terms before paying.",
      ],
    ],
  },
  {
    path: "guides/how-to-identify-fake-discounts",
    title: "How to spot a misleading discount",
    query: "",
    intro:
      "A large markdown can be real arithmetic and still be a poor deal. Start with prices shoppers could actually pay for the same product.",
    steps: [
      [
        "Replace MRP with a recent price",
        "A ₹6,000 item advertised at 40% off ₹10,000 is ₹500 higher than a previous ₹5,500 offer. Look at several observed days to avoid relying on a single flash sale.",
      ],
      [
        "Remove conditional savings",
        "Take out trade-in credits and discounts for cards you do not have. Add delivery and handling charges, then check whether the coupon still applies.",
      ],
      [
        "Check quantity and model year",
        "A ₹90 refill containing 750 ml costs ₹120 per litre. The ₹110 one-litre pack costs less per use. Check suffixes on electronics in the same way.",
      ],
    ],
  },
];
export const comparison = "compare/iphone-17-vs-galaxy-s26";
export const paths = ["deals/today", comparison, ...guides.map((g) => g.path)];
