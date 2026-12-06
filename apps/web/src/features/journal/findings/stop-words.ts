/**
 * Words too common to say anything about a day, in the two languages the
 * journal is written in, and the few words an evening journal says nearly
 * every evening, such as "Tag" and "Abend". They are compared in lower case
 * and with their umlauts, the way `word-index.ts` folds a word. Words shorter
 * than three letters never reach this list.
 */

const german = `
abend abends aber alle allem allen aller alles als also auch auf aus bei beide beiden beim
bereits bin bis bist dabei dadurch dafür dagegen daher damit danach dann daran
darauf daraus darin darüber darum das dass davon davor dazu dein deine deinem
deinen deiner dem den denn der des deshalb dessen dich die dies diese diesem
diesen dieser dieses dir doch dort durch eben eher eigentlich ein eine einem
einen einer eines einfach einige einmal erst etwas euch euer eure fast für gab
ganz gar gegen gehabt geht gemacht genau gerade gestern gewesen gibt ging hab
habe haben hast hat hatte hatten hätte hätten heute hier hin hinter ich ihm ihn
ihnen ihr ihre ihrem ihren ihrer immer ins irgendwie ist jede jedem jeden jeder
jedes jetzt kann kannst kein keine keinem keinen keiner können konnte konnten
könnte mal man manche mehr mein meine meinem meinen meiner mich mir mit morgen
morgens muss musste müssen nach nachdem nicht nichts noch nun nur oder ohne schon sehr sein
seine seinem seinen seiner seit selbst sich sie sind soll sollen sollte sondern
sonst tag tage tagen über und uns unser unsere unter viel viele vom von vor während war waren
warst was weg weil weiter welche wenn wer werde werden wie wieder will wir wird woche
wirst wohl wollen wollte worden wurde wurden würde würden zum zur zwar zwischen
`;

const english = `
about above after again against all also although always and any are aren
because been before being below between both but can cannot could couldn day days did
didn does doesn doing don done down during each even evening every few for from further
get got had hadn has hasn have haven her here hers herself him himself his how
into isn its itself just like made make many may maybe might mine more morning most
much must myself never not now off once one only other our ours ourselves out
over own quite really same shall she should shouldn since some still such than
that the their theirs them themselves then there these they this those though
through today too under until very was wasn way week went were weren what when where
which while who whom whose why will with won would wouldn yesterday yet you
your yours yourself
`;

export const stopWords: ReadonlySet<string> = new Set(
  `${german} ${english}`.split(/\s+/u).filter((word) => word !== ''),
);
