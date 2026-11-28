import CustomerQuoteForm from "../../../components/customer-file/quote-form";
import { loadQuoteEdits } from "../../../lib/customer-quotes-server";

export default async function EditQuotePage() {
  return <CustomerQuoteForm mode="edit" edits={await loadQuoteEdits()} />;
}
