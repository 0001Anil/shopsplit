export const categories = [
  {
    id: "phones",
    title: "Smartphones",
    query: "5G smartphones 128GB",
    min: 4500,
    match: /phone|5g|galaxy|redmi|motorola|vivo|oppo|realme/i,
  },
  {
    id: "laptops",
    title: "Laptops",
    query: "laptops 16gb ram 512gb ssd",
    min: 15000,
    match:
      /laptop|notebook|macbook|ideapad|vivobook|thinkpad|inspiron|pavilion|aspire/i,
  },
  {
    id: "audio",
    title: "Audio",
    query: "wireless bluetooth earbuds",
    min: 350,
    match: /earbud|earphone|airpods|airdopes|buds|tws|headphone/i,
  },
  {
    id: "watches",
    title: "Smartwatches",
    query: "smartwatches bluetooth calling",
    min: 500,
    match: /watch|wearable|noise|fire.boltt/i,
  },
  {
    id: "televisions",
    title: "Televisions",
    query: "4K smart LED TV 43 inch",
    min: 8000,
    match: /television|\btv\b|smarttv/i,
  },
  {
    id: "kitchen",
    title: "Kitchen",
    query: "air fryer 4 litre",
    min: 1200,
    match: /fryer|airfry/i,
  },
  {
    id: "shoes",
    title: "Running shoes",
    query: "running shoes sneakers",
    min: 400,
    match: /running|\brun\b|jogging/i,
  },
  {
    id: "travel",
    title: "Travel",
    query: "cabin trolley suitcase luggage",
    min: 700,
    match: /cabin|suitcase|luggage|trolley|spinner/i,
  },
];
export type Category = (typeof categories)[number];
export type Offer = {
  title: string;
  store: string;
  price: number;
  old: number | null;
  image: string;
  url: string;
  discount: number;
  score: number;
};
export const tasks = () =>
  categories.map((c) => ({
    keyword: c.query,
    language_code: "en",
    location_code: 2356,
    depth: 40,
    priority: 1,
    tag: c.id,
  }));
