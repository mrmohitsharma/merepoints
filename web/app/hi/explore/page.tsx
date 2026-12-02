import { exploreMeta, explorePage } from '@/components/seo-pages';

export const generateMetadata = () => exploreMeta('hi');
export default function Page() { return explorePage('hi'); }
