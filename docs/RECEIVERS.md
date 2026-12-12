# Request tower audio access

1. Review the [provider documentation](https://dev.ibonav.aero/atc/broadcasts) and choose **ATC Broadcasts Access** in the [application form](https://forms.ibosoft.net.tr/ais-api-access-request-form/).
2. Include the public site and repository. Confirm that the operator allows direct public playback, including any preview domains you intend to test. Suggested wording follows.

> Meridian is a public map at https://meridian-two-vert.vercel.app/ with source at https://github.com/KibouAkari/Meridian. May we offer user initiated playback of your shared tower frequencies alongside aircraft reports? The browser would connect directly to your audio service. We would credit you and would not record or redistribute audio files. Please confirm approved airports, domains, listener limits and attribution requirements. We are especially interested in Zürich (LSZH) and Munich (EDDM). Which towers are available for this use?

3. After written approval, set the build variable `IBONAV_APPROVED_AIRPORTS` to a comma separated list of approved ICAO codes that the provider currently publishes. Redeploy. Missing tower entries fail the build. For another operator use `MERIDIAN_PUBLIC_RECEIVERS` as described in the README. Both options expose playback URLs to browsers. Keep private keys and signed links out.
4. Select a flight near a covered airport or on a matching route. Choose **Listen**. Confirm actual speech, the airport and frequency, then switch channels and check that the previous one stops. Record the date and device. A connected player alone does not confirm speech or identify a specific pilot.
