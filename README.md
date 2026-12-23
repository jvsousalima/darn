# Darn

Browser robots break when the site changes. Darn gives a Playwright script a memory: when a button gets a new id, a new text or a new place, the robot **finds where it went, finishes the job and writes the fix for its own script**. When it isn't sure, it stops instead of pressing the wrong thing.

**Try it:** https://darn-robot.vercel.app, in English and in [Brazilian Portuguese](https://darn-robot.vercel.app/?lang=pt)

![A yarn shop with everything moved around. A thread goes from where each button was to where it is now, and the script beside it has the new selectors](docs/preview.jpg)

## On real sites

1,574 links from 49 sites, as they were in early 2021, looked for in the same sites in early 2025:

| | Right link | Wrong link | Found nothing, or stopped |
| --- | --- | --- | --- |
| Selector copied from the browser | 45% | 13%, with no warning | 42% |
| The same selector with Darn | **80%** | **0.5%** | 20% |

When the right one was taken off the page, Darn chose something else in 2.1% of 1,669 tries.

I chose the clues while looking at mistakes in 16 of these sites. On the other 33, which I only opened after that, Darn got 82% right and 0.4% wrong.

What these numbers don't say:

- The right answers come from the address of each link, which was hidden from Darn. Links that also changed their address are not counted, and those are the harder ones.
- A selector copied from the browser is the most fragile kind. One written with care breaks less.
- Most of the test is links. There were few fields that could be checked, and the text that a robot reads was not measured.
- Darn supposes that, when a selector breaks, the thing is really gone 1 time in 4. I didn't measure that number. If it is more on your sites, raise `sure`.
- Each site was answered with what the other sites taught, never with its own answers.

The test is in [`bench/`](bench). The old pages come from [Common Crawl](https://commoncrawl.org) and are not in this repository.

## Use it

```sh
npm install github:jvsousalima/darn
```

```ts
import { darn } from 'darn'

const robot = darn(page, { memory: 'shop.json' })

await robot.fill('#qty', '2')
await robot.click('#add-to-cart')
const total = await robot.text('#cart-total')

robot.finish()
```

On the first run it learns what each selector finds and keeps that in `shop.json`. Keep this file in the repository, next to the script. Later runs only look for another place when a selector finds nothing, or finds something else.

There are also `select`, `check` and `find`, which gives the element to use as you like.

When the site changes, the run still ends and the fixes wait for you:

```sh
npx darn show shop.json
npx darn fix shop.json shop.ts
```

```diff
- await robot.click('#add-to-cart')
+ await robot.click('role=button[name="Add to cart"]')
```

| Option | Default | |
| --- | --- | --- |
| `memory` | | The file where it keeps what it knows |
| `sure` | `0.9` | How sure it must be to go on alone. |
| `timeout` | `5000` | How long to wait for an element before looking for where it went |
| `onRepair` | | Called at each repair, to send a message, for example |

When it stops, it throws `Lost`, with the closest elements and how likely each one is.

## How it decides

It compares what it remembers with everything on the page: text, address, field name, id, heading, neighbours, part of the page and more. Each clue adds or removes points, and the points become a chance for each element, and one for "it is not here any more". It goes on only with 90% or more.

- **A selector that works can be wrong.** When an old id goes to another button, the robot notices that the button is not the one it knew.
- **Buttons say the same in many ways.** "Add to cart" and "Add to basket" count as the same, in English and in Portuguese.
- **The points were learned**, starting from guesses, from the sites in the test. The ones for field names, test ids and labels were set by hand, because the test can't measure them.

It runs on your computer, in the page that the robot already has open. It sends nothing anywhere.

## What it doesn't do

- It looks at the page, not inside iframes.
- It doesn't learn new steps. If the shop now asks for a postal code first, the robot stops.
- It doesn't get past logins, CAPTCHAs or anything that a site uses to keep robots out.

## On your computer

```sh
npm install
npm run dev
npm test
```

The tests use the Chrome installed on the computer. To repeat the measurement, `npx tsx bench/fetch.ts` downloads the pages, one at a time, and `npm run bench` does the rest.

MIT
