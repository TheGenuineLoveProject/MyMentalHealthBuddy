import { Link } from "wouter";
import SEO from "@/components/SEO";

export default function WashingtonHealthPrivacy() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <SEO
        title="Washington Consumer Health Data Privacy Policy | MyMentalHealthBuddy"
        description="How MyMentalHealthBuddy handles consumer health data for Washington residents."
      />
      <h1 className="text-3xl font-bold mb-4">Washington Consumer Health Data Privacy Policy</h1>
      <p className="mb-4">
        This policy describes how MyMentalHealthBuddy, operated by Aaliyah Draws Art LLC, collects and uses consumer health data for people in Washington, including journal entries, mood check-ins, and chat messages.
      </p>
      <h2 className="text-xl font-semibold mt-6 mb-2">What we collect</h2>
      <p className="mb-4">
        If you choose to use those features, we collect the journal, mood, and chat content you enter, plus the consent record that lets us store it.
      </p>
      <h2 className="text-xl font-semibold mt-6 mb-2">How we use it</h2>
      <p className="mb-4">
        We use consumer health data only to provide the wellness features you ask for, keep the service secure, and meet legal duties. We do not sell consumer health data. We do not use advertising trackers.
      </p>
      <h2 className="text-xl font-semibold mt-6 mb-2">Sharing</h2>
      <p className="mb-4">
        We share consumer health data only with service providers that help run the feature you used, such as hosting and the AI provider for a chat reply, and only as needed for that purpose. We do not share it for advertising.
      </p>
      <h2 className="text-xl font-semibold mt-6 mb-2">Your choices</h2>
      <p className="mb-4">
        You can ask to access, delete, or withdraw consent for consumer health data by using account settings or emailing the support address on the contact page. Withdrawing consent stops new collection for those features.
      </p>
      <p>
        <Link href="/privacy" className="underline">Back to the Privacy Policy</Link>
      </p>
    </div>
  );
}
