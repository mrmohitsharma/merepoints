/**
 * Company details shown on the website, Terms, Privacy and Refund pages.
 * Same company as the Go Live project. Values marked "[…]" are not in the Go Live repo
 * (they are set there only as server env vars) and must be filled in before launch.
 */
export const COMPANY = {
  brand: 'Mere Points',
  legalName: 'S. R Fairway Ventures',
  address: 'Gurgaon, Haryana, India',
  supportEmail: 'support@merepoints.com',
  phone: '+919446603568' as string | null,
  grievanceOfficer: 'Mohit Sharma',
  jurisdiction: 'Gurugram, Haryana',
  domain: 'merepoints.com',
  updated: '23 November 2026',
  playStoreUrl: null as string | null,
  appStoreUrl: null as string | null,
  apkUrl: '/merepoints.apk',
};

/** True while any required legal detail is still a placeholder. */
export const companyIncomplete = false;
