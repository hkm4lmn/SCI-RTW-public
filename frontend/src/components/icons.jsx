import React from "react";

// Sidebar icons: simple 20px line drawings, decorative (the label carries
// the meaning), so they are hidden from screen readers.
const PATHS = {
  dashboard: <><rect x="3" y="3" width="6" height="8" rx="1" /><rect x="11" y="3" width="6" height="5" rx="1" /><rect x="3" y="13" width="6" height="4" rx="1" /><rect x="11" y="10" width="6" height="7" rx="1" /></>,
  patients: <><circle cx="7.5" cy="7" r="2.8" /><path d="M2.5 16.5c.5-3 2.4-4.5 5-4.5s4.5 1.500 5 4.5" /><circle cx="14.5" cy="8" r="2" /><path d="M14.200 12.200c1.900.1 3 1.300 3.400 3.300" /></>,
  predict: <><path d="M3 16.500 8 10l3 3 6-8.500" /><path d="M13.500 4.500H17V8" /></>,
  insights: <><path d="M3 17V9" /><path d="M8 17V4" /><path d="M13 17v-6" /><path d="M17.500 17H2.500" /></>,
  history: <><circle cx="10" cy="10" r="7" /><path d="M10 6v4.300l2.800 1.700" /></>,
  users: <><circle cx="10" cy="7" r="3" /><path d="M4 17c.6-3.300 2.900-5 6-5s5.400 1.700 6 5" /></>,
  // Brand mark: a column of vertebrae.
  spine: <><rect x="6.500" y="2" width="7" height="3.200" rx="1.200" /><rect x="6" y="6.800" width="8" height="3.200" rx="1.200" /><rect x="6.500" y="11.600" width="7" height="3.200" rx="1.200" /><path d="M8.500 16.500 10 18l1.500-1.500" /></>,
  calendar: <><rect x="3" y="4.500" width="14" height="12.500" rx="2" /><path d="M3 8.500h14" /><path d="M7 2.500v4M13 2.500v4" /></>,
  clipboard: <><rect x="4.500" y="3.500" width="11" height="14" rx="1.800" /><path d="M7.500 3.500V2.500h5v1" /><path d="M7.500 9h5M7.500 12.500h3.500" /></>,
  target: <><circle cx="10" cy="10" r="7" /><circle cx="10" cy="10" r="3.800" /><circle cx="10" cy="10" r="0.900" /></>,
  check: <><circle cx="10" cy="10" r="7" /><path d="m7 10.200 2.100 2.100L13.300 8" /></>,
  arrow: <><path d="M7.500 5 12.500 10l-5 5" /></>,
  user: <><circle cx="10" cy="7" r="3.200" /><path d="M4 17c.700-3.300 3-5 6-5s5.300 1.700 6 5" /></>,
  key: <><circle cx="7" cy="12.500" r="3.200" /><path d="m9.300 10.200 6.200-6.200M13.300 6.200l2 2M11.800 7.700l1.500 1.500" /></>,
  camera: <><path d="M3 7.500A1.500 1.500 0 0 1 4.500 6h2l1.300-2h4.400l1.300 2h2A1.500 1.500 0 0 1 17 7.500v7A1.500 1.500 0 0 1 15.500 16h-11A1.500 1.500 0 0 1 3 14.500z" /><circle cx="10" cy="10.800" r="2.800" /></>,
  chevron: <><path d="m5.500 8 4.500 4.500L14.500 8" /></>,
  review: <><path d="M4 10a6 6 0 1 0 1.800-4.300" /><path d="M4 3.500v3h3" /></>,
  note: <><path d="M5 3h7l3 3v11H5z" /><path d="M12 3v3h3" /><path d="M7.500 10h5M7.500 13h3.500" /></>,
  logout:<><path d="M8 3H4.500A1.500 1.500 0 0 0 3 4.500v11A1.500 1.500 0 0 0 4.500 17H8" /><path d="M12.500 13.500 16 10l-3.500-3.500" /><path d="M16 10H7.500" /></>,
};

export default function Icon({ name, size = 18 }) {
  return (
    <svg className="icon" viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor"
         strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}
