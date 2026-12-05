/** Rules for state and city pages, used by the website build and by Super Admin. */
export const MIN_CONTENT_WORDS = 800;
export const MIN_LISTED_TO_INDEX = 3;
export const wordCount = (s: string) => s.split(/\s+/).filter((w) => w && !/^#+$/.test(w)).length;
export const slugOf = (s: string) => s.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
