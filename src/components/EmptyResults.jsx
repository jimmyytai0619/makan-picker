import { LcdBowl } from './PixelBowl'

const MESSAGES = {
  area: { title: 'No food places found here', hint: 'The map has nothing within this distance. Try a bigger distance or another area.' },
  closed: { title: 'Everything here is closed right now', hint: 'Turn off "Hide places scheduled closed" to see them anyway.' },
  'none left': { title: 'No places left', hint: 'The last one was closed. Try a wider search, another area, or no craving.' },
  picks: { title: 'No picks left', hint: 'The places you liked are closed or hidden. Go back to keep swiping.' },
  hidden: { title: "You've hidden every place here", hint: 'Bring some back from your hidden places, or try another area.' },
}

/** The empty bowl page: says WHY there is nothing to show, and what to change. */
export default function EmptyResults({ reason, craving, mallName, onBack }) {
  const { title, hint } =
    mallName && (reason === 'craving' || reason === 'area')
      ? { title: reason === 'craving' ? `Nothing for "${craving}" in ${mallName}` : `No food places listed in ${mallName}`, hint: 'The map doesn\'t list every shop in a mall. Choose "Mall + nearby" to see more.' }
      : reason === 'craving'
      ? { title: `Nothing found for "${craving}"`, hint: 'The map may not list every dish. Try another word, or clear your craving.' }
      : (MESSAGES[reason] ?? { title: 'No places to show', hint: 'Go back and change your search.' })
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-4 text-center">
      <LcdBowl mood="sad" className="w-36" />
      <div>
        <p className="text-lg font-extrabold text-plum [overflow-wrap:anywhere]">{title}</p>
        <p className="mt-1 text-sm font-semibold text-plum/70">{hint}</p>
      </div>
      <button onClick={onBack} className="sticker-button rounded-full bg-candy-pink px-6 py-3 font-black text-white hover:bg-candy-pink-deep">
        {reason === 'picks' ? 'Back to my picks' : 'Change filters'}
      </button>
    </div>
  )
}
