import CustomerQuoteView from "../../../components/customer-file/quote-view";
import { loadQuoteEdits } from "../../../lib/customer-quotes-server";

export default async function ViewQuotePage() {
  return <CustomerQuoteView edits={await loadQuoteEdits()} />;
}
