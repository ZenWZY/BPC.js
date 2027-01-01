# BPC.js
A JavaScript library used to generate 68.5KHz BPC which used for Radio controlled timepieces

```html
<script src="https://unpkg.com/bpc.js@0.0.4/bpc.js" type="text/javascript"></script>

<script type="text/javascript">
BPCStart();
</script>
```
### [Demo web site](https://www.g-xiake.com)

### Tests

```sh
npm test
```

Needs Node 20.4 or later. The suite checks every frame against an independent
decoder written from the BPC frame table, for instants from 2000 to 2099 and in
several time zones (including ones with daylight saving time), and drives
`BPCStart` with fake timers and a fake Web Audio API to check the keyed carrier.
