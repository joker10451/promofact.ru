# Perfluence social publication cutoff, 31 December 2026 (MSK)

Authenticated Perfluence notices [118906](https://dash.perfluence.net/entries/118906) and [118482](https://dash.perfluence.net/entries/118482) specify that placement and registration of Telegram and YouTube advertising publications end after 30 December inclusive. The boundary is `2026-12-30T21:00:00.000Z`, i.e. 31 December 00:00 MSK. Notice [118908](https://dash.perfluence.net/entries/118908) removes both platforms for SberDevices on 25 December; the prior [118792](https://dash.perfluence.net/entries/118792) already prohibits SberDevices Telegram from that date. These guards do not authorize any historical deletions.

## Routing and scope
- Automated coupon/public-channel Telegram sends are guarded at selection and final send, including fallback from rejected media and retries. Site-attributed Perfluence links remain Perfluence promotions if sent to Telegram; the link itself is not a social permission.
- Other-network promotions require consistent source evidence. Unclassified and mixed affiliate campaigns are deferred; an authenticated private admin notification remains outside public promotional posting. General bot navigation stays active, but stale queued coupon replies are checked again at dispatch/edit fallback.
- Autopilot and flash activation preserve the verified website account. Unclassified accounts cannot be guessed after cutoff. Generic legacy project chooser without dependable project/account identity is deferred from December 25 rather than risk immediately restricted SberDevices activation.
- Perfluence HTTP and browser report mutators guard both before opening and before uploading proof/submitting. From the cutoff an exact verified website report form plus same-origin HTTPS website link is required. Historical reads remain available. No fabricated reporting or historical deletion.
- Automatic article/digest candidates and generated YouTube promotional videos without reliable per-campaign source provenance are deferred, not relabeled as editorial. Ordinary independent editorial and approved other-network work may continue through explicitly identified independent paths. Website operation/content and independent VK are not disabled.
- Legacy Telegram promotional scripts use the shared gate. No credential operation or live external posting is part of this change.

Manual postings or direct provider operations outside this repository remain outside the code guard. Existing pending publication rows and historical media remain untouched. Reopening requires confirmed new official permission and deliberate code change, not automatic dates or an environment bypass.

## Verification
The existing Telegram and Perfluence automation suites exercise exact mocked dates, pre-cutoff positives, post-cutoff denials, retry/queue/form races and website/admin/verified independent-network positive controls. No production provider requests are made in the added tests. The older compatibility scenarios explicitly use the pre-global-cutoff clock.

## Release blocker: two standalone historical scripts
`git grep` of the exact base finds no tracked callers of `scripts/post-1977-direct.js` or `scripts/post-tanuki.js` outside those files (including workflows and package commands). Their direct execution remains an unmanaged legacy path; neither is included in this draft. They must not be executed or scheduled, and their separate remediation must be verified before claiming complete repository-wide coverage. The draft is not approval to deploy. No historical content or credentials were changed.
