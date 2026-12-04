import { Page, StateBlock } from "../../../components/catalog-ui";

export default function NotFound() {
  return (
    <Page>
      <StateBlock
        title="We could not find that page. / পাতাটি পাওয়া যায়নি।"
        description="Check the address, or start again from the home page. / ঠিকানাটি দেখুন, অথবা হোম পেজ থেকে আবার শুরু করুন।"
      />
    </Page>
  );
}
