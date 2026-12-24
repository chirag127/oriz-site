import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@chirag127/oriz-shell/ui/accordion';

export interface FaqItem {
  q: string;
  a: string;
}

export default function Faq({ items }: { items: FaqItem[] }) {
  return (
    <Accordion type="single" collapsible className="min-w-0 max-w-3xl">
      {items.map((f, i) => (
        <AccordionItem key={f.q} value={`q${i}`}>
          <AccordionTrigger className="wrap-anywhere">{f.q}</AccordionTrigger>
          <AccordionContent className="wrap-anywhere leading-relaxed">{f.a}</AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
