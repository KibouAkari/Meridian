import test from 'node:test'
import assert from 'node:assert/strict'
import { signalGroups } from '../public/signals.js'
import { towerFeeds } from '../lib/ibonav.mjs'
import { playlist, segment } from '../api/coast.mjs'
import cameras from '../public/coast.json' with {type:'json'}

test('coincident video dots, photo dots and radios stay in independent groups', () => {
  const points = ['radio','stills','cameras','cameras'].map(kind => ({kind}))
  const groups = signalGroups(points, () => [25,25], 60,60,4)
  assert.deepEqual(groups.map(g=>g.members.length),[1,1,2])
  assert.deepEqual(groups.flatMap(g=>g.members),points)
})

test('tower importer selects approved airports and explicit tower channels only', () => {
  const service = {'_1-service-designation':'TWR','_2-call-sign':'Example Tower'}
  const c = {type:'aerodrome',url:'tower',freq:'123.4','ad-2-18':[service]}
  const pages = [{category:'aerodrome',ident:'exaa',channels:[
    c,c,{...c,url:'../invalid'},{...c,url:'app','ad-2-18':[{...service,'_1-service-designation':'APP'}]},
  ]}]
  assert.deepEqual(towerFeeds(pages,[]),{})
  assert.equal(towerFeeds(pages,['EXAA']).EXAA.length,1)
  assert.throws(()=>towerFeeds(pages,['LSZH']))
})

const id = 'soyamisaki_lt'
const now = Date.parse('2026-12-12T18:01:00Z')
const file = '2026-12-13-03-00-59-000.ts'
const path = segment(id,file,now).path
const prefix = '#EXTM3U\n#EXT-X-MEDIA-SEQUENCE:345\n'
const source = prefix+'#EXTINF:1,\n/realmovie/'+path

test('coast player keeps the live edge with absolute source times and stable numbering', () => {
  assert.equal(new Set(cameras.map(row=>row[3])).size,cameras.length)
  const input = prefix+Array.from({length:31},(_,i)=>
    '#EXTINF:1,\n/realmovie/'+path.replace('59-000.ts',(29+i)+'-000.ts')).join('\n')
  const output = playlist(id,input,now)
  assert.match(output,/#EXT-X-MEDIA-SEQUENCE:346/)
  assert.equal(output.match(/\/api\/coast/g).length,30)
  assert.match(output,/#EXT-X-PROGRAM-DATE-TIME:2026-12-12T18:00:59.000Z/)
  assert.ok(output.includes('/api/coast?id='+id+'&segment='+file))
})

test('coast player rejects recordings, stale or future frames and unrelated paths', () => {
  assert.throws(()=>playlist(id,source+'\n#EXT-X-ENDLIST',now))
  assert.throws(()=>playlist(id,source,now+180000))
  assert.throws(()=>playlist(id,source,now-180000))
  assert.throws(()=>playlist(id,source.replace('/realmovie/','/elsewhere/'),now))
  assert.throws(()=>segment('unknown',file,now))
  assert.throws(()=>segment(id,'../'+file,now))
})
