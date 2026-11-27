import { QueryProvider } from '@/components/query-provider';
import Tourpass from '@/components/tourpass';
import { places } from '@/lib/modules/catalog/public';
import { capabilities, naverMapClientId } from '@/lib/server';
export default function Page() {
  return (
    <QueryProvider>
      <Tourpass
        places={places}
        capabilities={capabilities()}
        naverMapClientId={naverMapClientId()}
      />
    </QueryProvider>
  );
}
export const dynamic = 'force-dynamic';
