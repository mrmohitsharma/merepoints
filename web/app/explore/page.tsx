import { exploreMeta, explorePage } from '@/components/seo-pages';

export const generateMetadata = () => exploreMeta('en');
export default function Page() { return explorePage('en'); }
