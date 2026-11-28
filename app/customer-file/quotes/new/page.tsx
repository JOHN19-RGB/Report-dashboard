import CustomerQuoteForm from "../../../components/customer-file/quote-form";
import { loadQuoteEdits } from "../../../lib/customer-quotes-server";

export default async function NewQuotePage() {
  return <CustomerQuoteForm mode="new" edits={await loadQuoteEdits()} />;
}
