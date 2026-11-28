import CustomerFileQuotes from "../../components/customer-file/quotes";
import { loadQuoteEdits } from "../../lib/customer-quotes-server";

// Saved quotes are read on every request so a new quote or status change shows up for everyone right away.
export default async function CustomerFileQuotesPage() {
  return <CustomerFileQuotes edits={await loadQuoteEdits()} />;
}
