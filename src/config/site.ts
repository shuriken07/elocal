export const siteConfig = {
  name: "elocal",
  tagline: "Meet locals who know the city best.",
  description:
    "Find, chat with, and book trusted locals in cities around the world.",
  supportEmail: "hello@elocal.example",
  nav: [
    { label: "Find locals", href: "/search" },
    { label: "Bookings", href: "/bookings" },
    { label: "Messages", href: "/messages" },
  ],
} as const;

export const LOCAL_SPECIALTIES = [
  "Food & Drink",
  "History",
  "Architecture",
  "Hidden Gems",
  "Nightlife",
  "Art & Culture",
  "Nature & Parks",
  "Shopping",
  "Photography",
  "Day Trips",
] as const;

export const COMMON_LANGUAGES = [
  "English",
  "Spanish",
  "French",
  "German",
  "Italian",
  "Portuguese",
  "Japanese",
  "Korean",
  "Mandarin",
  "Hindi",
  "Arabic",
  "Dutch",
] as const;

export const SUPPORTED_CURRENCIES = ["USD", "EUR", "GBP", "JPY", "INR"] as const;
