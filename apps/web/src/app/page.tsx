import { SearchMap } from '@/components/search-map';
import { ButtonLink } from '@/components/ui';

const steps = [
  {
    title: 'Compatible donors only',
    body: 'A request for B+ reaches O−, O+, B− and B+ donors. Nobody else is disturbed.',
  },
  {
    title: 'Eligible and nearby',
    body: 'Donors who gave blood in the last 90 days are skipped. The search starts at 5 km and widens only if needed.',
  },
  {
    title: 'Private by default',
    body: 'Requesters see “Donor, 2.3 km away”. Phone numbers are shared only after a donor says “I’m going”.',
  },
];

export default function Home() {
  return (
    <div className="mx-auto max-w-5xl px-4">
      <section className="grid items-center gap-12 py-12 lg:grid-cols-2 lg:py-20">
        <div>
          <h1 className="text-4xl font-medium leading-[1.08] tracking-[-0.02em] sm:text-5xl">
            Find blood donors near the hospital in Islamabad and Rawalpindi
          </h1>
          <p className="mt-6 text-lg text-stone-600">
            Instead of posting in WhatsApp groups and hoping, BloodLink sends each urgent request to the donors who can
            actually help: the right blood group, eligible to donate, and close by.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href="/signup">Become a donor</ButtonLink>
            <ButtonLink href="/login" variant="secondary">
              Log in
            </ButtonLink>
          </div>
        </div>
        <SearchMap />
      </section>

      <section className="grid gap-8 border-t border-stone-900/10 py-12 lg:grid-cols-[1fr_2fr] lg:py-16">
        <h2 className="text-2xl font-medium">Who gets the alert</h2>
        <dl className="divide-y divide-stone-900/10">
          {steps.map((s) => (
            <div key={s.title} className="grid gap-1 py-6 first:pt-0 last:pb-0 sm:grid-cols-[200px_1fr] sm:gap-6">
              <dt className="font-medium">{s.title}</dt>
              <dd className="text-stone-600">{s.body}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
