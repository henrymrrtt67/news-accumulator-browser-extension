# Chrome Web Store listing (draft)

**Name:** Bullpen. Who owns this?

**Summary** (max 132 characters):
See who owns the Australian news site you're reading, whether it's paywalled, and what else that company owns.

**Category:** News & Weather. **Language:** English (Australia).

**Description:**

> Ever wondered who's really behind the news you read?
>
> "Who owns this?" shows the company behind the Australian news site you're on, right in your toolbar.
>
> • A coloured badge tells you the owner at a glance: Nine, News Corp, Seven, ACM, the ABC, SBS, the Guardian and more
> • Click it to see the owner, what kind of organisation it is (public broadcaster, commercial, trust-owned,
>   not-for-profit), and how it describes itself in its own words
> • See every other outlet the same company owns, from metro papers to country mastheads
> • Know before you click whether a site is subscriber-only
> • Reading an article? Search for other coverage of the same story, across all Australian news or one owner's
>   sites at a time, to see who else is reporting it
> • Covers 204 outlets across 195 sites, including the regional and local papers of ACM, Star News Group, Times News
>   Group and Seven West, and dozens of independents
>
> Private by design: no account, no tracking, and nothing you browse ever leaves your computer. The extension only
> runs on the news sites it knows about.
>
> I am Henry Merritt and I am looking to create a greater news accumulation app for everyday Australians wanting to keep up to date with the news that matters to them. In the
> future I will be creating an application that will highlight news that is local to the reader, by allowing the app to either read your location and highlighting the local
> news, or selecting a part of the country and finding their local news. 
>
> It's free, with no ads or tracking. If you'd like to support the project, there's an optional Ko-fi link in the
> extension: https://ko-fi.com/henrymerritt50088

**Screenshots**: five, each with the popup open over a real page. The first is the one most people see.

1. **Main shot:** an SMH or Age article. The blue **9** badge in the toolbar, "You're reading The Sydney Morning
   Herald", the Nine card with its own description, and the top of "Find other coverage".
2. **Find other coverage:** an ABC or Guardian article about a story most outlets cover (a rate decision, a federal
   announcement), with the popup scrolled so the coverage section fills it: the headline in the search box, the
   Google News link and the coloured owner buttons.
3. **A regional paper:** the Broome Advertiser (thewest.com.au/news/broome-advertiser, Seven, 20 outlets) or a
   Times News Group paper such as the Geelong Times. A local paper owned by a big group.
4. **A paywalled News Corp site:** the Daily Telegraph or Herald Sun, with the **NC** badge, "Subscriber only" and
   the list of News Corp mastheads.
5. **Browse every owner:** the popup on a non-news site ("Australian news owners"), with "star" typed in the search
   so it filters to Star News Group.

Sizes:

- **Chrome:** exactly 1280×800 (or 640×400), one to five, the first being the main one. Also a **440×280 small
  promo tile**: the logo and "Who owns this?" on a plain background.
- **Edge Add-ons:** 1280×800 is accepted; reuse the Chrome set.
- **Firefox Add-ons:** any size; reuse the Chrome set.
- On a high-resolution or scaled Windows display, captures come out larger (e.g. 2560×1600): resize to exactly
  1280×800 before uploading, as Chrome rejects any other size.

Keep them clean:

- Use a fresh browser profile or a guest window: no bookmarks bar, other extensions, profile picture or signed-in
  accounts.
- Pin only this extension, so its badge stands out in the toolbar.
- Choose neutral headlines: no crime, deaths or divisive politics. They date fast and can draw complaints.
- Let the popup cover most of the article, so the focus is the extension, not the outlet's content and branding.
- Optional: one shot in dark mode, which the popup supports.

**Single purpose** (required): Shows who owns the Australian news website in the current tab.

**Permission justification** (required for host permissions):
The extension needs access to the listed Australian news websites only, so it can read the address of the current
tab on those sites and show which company owns that outlet, and read the tab's title to offer searches for other
coverage of the article. It does not read page content, does not run on any other site, and sends no data
anywhere: a search only runs if the user clicks its link.

**Data usage** (privacy practices tab): tick "This item does not collect user data". Privacy policy URL:
https://gist.github.com/henrymrrtt67/4f76c57f1ce6a117226d3fa62efb9f59 (a public copy of `PRIVACY.md`; use the same
link for Edge Add-ons and Firefox Add-ons).
