const GAMES = [
  {
    img: 'jaquette/beheaded.png',
    title: 'BEHEADED',
    desc: 'Plateformer pixel art 2D nerveux : un hommage décapitant à Dead Cells sur ToncPlay !',
    link: 'jeux/beheaded/index.html',
    genre: 'Plateforme',
    tags: ['Plateforme', 'Combat'],
    date: '13/12/2026',
    iso: '2026-12-13',
    screens: ['images/screens/beheaded/1.png', 'images/screens/beheaded/2.png']
  },
  {
    img: 'jaquette/cartono.jpg',
    title: 'Cartono',
    desc: 'Extrayez le papier, ondulez le carton, convergez les chaînes. Devenez la légende de l\'embalage.',
    link: 'jeux/cartono/index.html',
    genre: 'Gestion',
    tags: ['Gestion', 'Statégie', 'Pixel Art'],
    date: '02/11/2026',
    iso: '2026-11-02',
    screens: ['images/screens/cartono/1.png', 'images/screens/cartono/2.png', 'images/screens/cartono/3.png', 'images/screens/cartono/4.png']
  },
  {
    img: 'jaquette/kraken.png',
    title: 'Procole Kraken',
    desc: 'Infiltrez un datacenter, piratez des données et échappez au redoutable Spectre-Réseau !',
    link: 'jeux/kraken/index.html',
    genre: 'Arcade',
    tags: ['Arcade', 'Infiltration', 'RogueLite'],
    date: '20/10/2026',
    iso: '2026-10-20',
    descLong: `
Avis aux hackers et nostalgiques de l'ère cyberpunk rétro ! Dans <i>Protocole Kraken</i>, prenez les commandes du drone d'infiltration WISP-4 et pénétrez les méandres du datacenter sécurisé ORPHÉE-9.<br><br>
<b>Votre Mission :</b><br>
Infiltrez les salles serveurs pour pirater et récolter de précieux fragments de données tout en évitant les patrouilles de drones gardiens et les pièges du réseau. Accumulez des FRAGs pour améliorer votre matériel dans le laboratoire (bouclier, vitesse, aimant à données...) entre chaque secteur.<br><br>
<b>Ce qui vous attend :</b><br>
• Un gameplay d'infiltration et d'arcade en pixel art procédural.<br>
• Un ennemi redoutable : le SPECTRE-RÉSEAU !<br>
• Un laboratoire d'améliorations permanent pour personnaliser votre drone.<br>
• <i>Si les voyants passent au rouge... courez vous réfugier dans le dock d'extraction avant la décompilation complète !</i>`,
    screens: ['images/screens/kraken/1.png', 'images/screens/kraken/2.png', 'images/screens/kraken/3.png']
  },
  {
    img: 'jaquette/ailedacier.jpg',
    title: 'Aile d\'Acier',
    desc: 'Tirez sur tout ce qui vole. Et sur le reste, au cas où.',
    link: 'jeux/ailedacier/index.html',
    genre: 'Shooter',
    tags: ['Shooter', 'Shoot EM UP', 'Arcade'],
    date: '14/10/2026',
    iso: '2026-10-14',
    screens: ['images/screens/ailedacier/1.png', 'images/screens/ailedacier/2.png', 'images/screens/ailedacier/3.png', 'images/screens/ailedacier/4.png']
  },
  {
    img: 'jaquette/retropulse.png',
    title: 'RetroPulse',
    desc: 'Enchaînez les notes en rythme sur des synthés rétros et surfez sur la vague synthwave !',
    link: 'jeux/retropulse/index.html',
    genre: 'Rythme',
    tags: ['rythme', 'musical'],
    date: '05/10/2026',
    iso: '2026-10-05',
    descLong: `<b>Le Pitch :</b><br>
      Chaussez vos meilleures spadrilles, mettez votre veste en cuir fluo et préparez vos doigts : <i>RetroPulse</i> vous catapulte directement dans les années 80 à travers un néon-trip musical survolté !<br><br>
      <b>Votre Mission :</b><br>
      Suivez la cadence, validez les notes au centième de seconde près et enchaînez les combos parfaits pour faire exploser le score. Plus la musique accélère, plus vos réflexes seront mis à rude épreuve.<br><br>
      <b>Ce qui vous attend :</b><br>
      • Une ambiance néon/synthwave rétro-futuriste ultra léchée.<br>
      • Des pistes rythmées exigeantes pour tester votre sens de la mesure et votre sang-froid.<br>
      • Une seule règle d'or : <i>Un faux pli dans le tempo, et c'est le fausse note assurée. Tapez en rythme !</i>`,
      screens: [
      'images/screens/retropulse/1.png',
      'images/screens/retropulse/2.png',
    ]},
    {
         img:   'jaquette/massecritique.png',
      title: 'Masse Critique', 
      desc: "Guidez un robot dans l'espace, ramassez des orbes et esquivez les débris spatiaux !",
      link:  'jeux/massecritique/index.html',    
      genre: 'Arcade', 
      tags:  ['Arcade', 'Survie'],
      date:  '29/09/2026', 
      iso:   '2026-09-29',
        // page fiche
      descLong: `<b>Le Pitch :</b><br>
      Perdu dans le vide intersidéral, votre petit robot a une mission vitale : éviter l'implosion ! Dans <i>Masse Critique</i>, vous devez slalomer à toute vitesse au milieu d'un champ de débris spatiaux particulièrement encombré.<br><br>
      <b>Votre Mission :</b><br>
      Récoltez un maximum d'orbes d'énergie pour alimenter vos systèmes, tout en esquivant les météores, les satellites en perdition et les vaisseaux qui croisent votre route. Plus vous tenez longtemps, plus le trafic spatial devient un enfer !<br><br>
      <b>Ce qui vous attend :</b><br>
      • Un jeu d'esquive spatial ultra-nerveux axé sur le score et les réflexes.<br>
      • Une difficulté progressive avec des vagues d'obstacles variées.<br>
      • Une seule règle d'or : <i>Si un satellite vous fonce dessus... ce n'est pas le moment de vérifier votre itinéraire GPS !</i>`,
      screens: [
      'images/screens/massecritique/1.png',
      'images/screens/massecritique/2.png',
    ]},
  {
     img:   'jaquette/suivezleguide.jpg',
     title: 'Suivez le Guide', 
     desc: "Inspiré des Lemmings : creuse, construis et sauve ces bons hommes du suicide collectif !",
     link:  'jeux/suivezleguide/index.html',    
     genre: 'Réflexion', 
     tags:  ['Réflexion', 'Plateforme'],
     date:  '27/09/2026', 
     iso:   '2026-09-27',
       // page fiche
     descLong: `<b>Le Pitch :</b><br>
     Ils sont mignons, extrêmement obéissants, mais ils ont le sens de l'orientation d'une huître en vacances. Dans <i>Suivez le Guide</i>, vous prenez les commandes d'une tribu de petits bonshommes qui avancent droit devant eux... même si cela signifie sauter d'une falaise ou foncer tête baissée dans un piège mortel !<br><br>
     <b>Votre Mission :</b><br>
     Devenez le chef de chantier suprême ! Distribuez les rôles au bon moment (creuseur, bâtisseur, bloqueur, parachutiste) pour sécuriser le parcours et guider un maximum de survivants jusqu'à la Porte de la Liberté. Un mauvais timing et c'est l'hécatombe garantie.<br><br>
     <b>Ce qui vous attend :</b><br>
     • Des dizaines de niveaux tactiques remplis de pièges vicieux et de casse-têtes.<br>
     • Un hommage vibrant aux grands classiques du jeu de réflexion rétro.<br>
     • Une seule règle d'or : <i>C'est vous le chef, chef ! Ne les laissez pas faire n'importe quoi !</i>`,
     screens: [
      'images/screens/suivezleguide/1.png',
      'images/screens/suivezleguide/2.png',
    ],
   },
  {
    img: 'jaquette/taxirush.jpg',
    title: 'Taxi Rush',
    desc: "C'est comme Crazy Taxi, mais en moins bien et avec le permis B obtenu au bénéfice du doute.",
    link: 'jeux/taxirush/index.html',
    genre: 'Arcade',
    tags: ['Arcade', 'Course', '3D'],
    date: '22/09/2026',
    iso: '2026-09-22',
    descLong: `<b>Le Pitch :</b><br>
    C'est comme Crazy Taxi, mais dans un monde taillé à la serpe et monté sur blocs ! Prenez le volant d'un taxi aussi carré que sa conduite et devenez le chauffeur le plus rapide (et le moins prudent) de la ville.<br><br>
    <b>Votre Mission :</b><br>
    Faites monter des clients cubiques au bord de la route, suivez la boussole et emmenez-les à destination avant que le chrono ne s'épuise. Esquivez la circulation, slalomez entre les immeubles rectangulaires et accumulez les recettes.<br><br>
    <b>Ce qui vous attend :</b><br>
    • Une conduite arcade nerveuse et prise en main immédiate.<br>
    • Un style visuel rétro tout en blocs et angles droits.<br>
    • De la déception, certainement !</i>`,
    screens: [
      'images/screens/taxirush/1.png',
      'images/screens/taxirush/2.png',
    ],
  },
  {
    img: 'jaquette/donjonbaluchon.png',
    title: 'Donjon & Baluchon',
    desc: "Oublie les dragons ! Ta mission : pousser tes baluchons aux bons endroits du donjon.",
    link: 'jeux/donjonbaluchon/index.html',
    genre: 'Réflexion',
    tags: ['Réflexion', 'Casse-tête'],
    date: '17/09/2026',
    iso: '2026-09-17',
    descLong: `<b>Le Pitch :</b><br>
    Oubliez les dragons et les princesses à sauver ! Dans <i>Donjon & Baluchon</i>, vous incarnez un brave chevalier confronté au défi ultime du Moyen Âge : la logistique et le rangement.<br><br>
    <b>Votre Mission :</b><br>
    Poussez méthodiquement vos sacs et baluchons sur les dalles de parquet désignées à travers les salles du donjon. Mais attention : un mouvement mal calculé et votre sac se retrouvera coincé contre un mur en pierre sans possibilité de reculer !<br><br>
    <b>Ce qui vous attend :</b><br>
    • Un gameplay de réflexion pur façon Sokoban en pixel art Soigné.<br>
    • Des casse-têtes tactiques où chaque déplacement doit être anticipé.<br>
    • Des commandes simples avec options d'annulation (Touche U) et de réinitialisation rapide (Touche R).<br>
    • Une seule règle d'or : <i>Un vrai héros ne tire jamais ses sacs, il les pousse avec honneur !</i>`,
    screens: [
      'images/screens/donjonbaluchon/1.png',
      'images/screens/donjonbaluchon/2.png',
    ],
  },
  {
    img: 'jaquette/sliderobot.png',
    title: 'Slide Robot',
    desc: 'Jeu de réflexion mécanique.',
    link: 'jeux/sliderobot/index.html',
    genre: 'Réflexion',
    tags: ['Réflexion', 'Logique', 'Stratégie'],
    date: '17/06/2026',
    iso: '2026-06-17',
    descLong: `<b>Le Pitch :</b><br>
    Retrouvez les sensations du célèbre jeu de plateau directement dans votre navigateur ! Dans <i>Slide Robot</i>, vos robots ont un petit problème de freins : une fois lancés, ils glissent en ligne droite jusqu'à rencontrer un obstacle ou un mur.<br><br>
    <b>Votre Mission :</b><br>
    Guidez le robot de la bonne couleur vers sa cible correspondante. Utilisez les obstacles du plateau et les autres robots comme rebords pour stopper vos courses et trouver le chemin le plus rapide et le plus efficace.<br><br>
    <b>Ce qui vous attend :</b><br>
    • Une adaptation fidèle du jeu de réflexion et de trajectoires culte.<br>
    • Des parties aléatoires pour faire chauffer vos méninges à l'infini.<br>
    • Un compteur de coups et un chrono pour mesurer vos meilleures performances.<br>
    • Une seule règle d'or : <i>Dans le doute, faites sauter un robot contre un mur, ça finit toujours par passer !</i>`,
    screens: [
      'images/screens/sliderobot/1.png',
      'images/screens/sliderobot/2.png',
    ],
  },
  {
    img: 'jaquette/cafetycoon.png',
    title: 'Café Tycoon',
    desc: 'Cultivez, Préparez, Progressez !',
    link: 'jeux/cafetycoon/index.html',
    genre: 'Gestion',
    tags: ['Gestion', 'Simulation', 'Idle'],
    date: '09/06/2026',
    iso: '2026-06-09',
    descLong: `<b>Le Pitch :</b><br>
    Bâtissez votre propre empire du grain ! Dans <i>Café Tycoon</i>, prenez le contrôle de toute la chaîne de production : de la plantation de caféiers jusqu'au service au comptoir de votre Coffee Shop.<br><br>
    <b>Votre Mission :</b><br>
    Cultivez vos parcelles pour récolter des grains bruts, débloquez des recettes gourmandes (Espresso, Latte, Cappuccino et le fameux Café ToncPlay) et servez vos clients en file d'attente. Automatisez votre affaire en engageant un jardinier et un Maître Barista pour faire tourner le business même pendant votre pause café !<br><br>
    <b>Ce qui vous attend :</b><br>
    • Un jeu de gestion incremental / idle addictif et complet.<br>
    • Une vraie stratégie commerciale : plantation, préparation et commerce.<br>
    • Une seule règle d'or : <i>Si le client commande un café... servez-le vite, parce qu'après ça va couper !</i>`,
    screens: [
      'images/screens/cafetycoon/1.png',
      'images/screens/cafetycoon/2.png',
      'images/screens/cafetycoon/3.png',
    ],
  },
  {
    img: 'jaquette/deadzonebastion.jpg',
    title: 'Dead Zone Bastion',
    desc: "Des zombies, du pixel et du tir. Plus simple que d'expliquer à mamie comment vider son cache !",
    link: 'jeux/deadzonebastion/index.html',
    genre: 'Action',
    tags: ['Action', 'Zombies', 'TD'],
    date: '25/01/2026',
    iso: '2026-01-25',
    descLong: `<b>Le Pitch :</b><br>
    Seul au milieu d'un désert aride rempli d'autobus rouillés, votre bastion constitue le dernier rempart de l'humanité face aux hordes d'infectés ! Dans ce Tower Defense acharné en pixel art, préparez-vous à essuyer des vagues de zombies de plus en plus agressives.<br><br>
    <b>Votre Mission :</b><br>
    Survivez jour après jour en éliminant les envahisseurs. Accumulez des pièces pendant les combats pour améliorer vos compétences en direct (dégâts, portée, tir multiple) ou déchaîner des sorts dévastateurs. Entre deux assauts, passez par le Laboratoire pour débloquer des améliorations permanentes grâce à vos diamants !<br><br>
    <b>Ce qui vous attend :</b><br>
    • Un Tower Defense rétro intense mêlant stratégie en temps réel et progression permanente.<br>
    • Un arbre de compétences complet : renforcez votre Bastion, votre Santé, votre Économie et vos Sorts.<br>
    • Une seule règle d'or : <i>Un bon zombie est un zombie qui se prend un tir critique dans le désert... Prenez un chewing-gum et feu à volonté !</i>`,
    screens: [
      'images/screens/deadzonebastion/1.png',
      'images/screens/deadzonebastion/2.png',
      'images/screens/deadzonebastion/3.png',
    ],
  },
  {
    img: 'jaquette/neonsnake.png',
    title: 'Neon Snake',
    desc: "Le serpent rétro en version néon. On a gardé la seule vraie règle : manger sans se mordre !",
    link: 'jeux/neonsnake/index.html',
    genre: 'Arcade',
    tags: ['Arcade', 'Rétro'],
    date: '06/01/2026',
    iso: '2026-01-06',
    descLong: `<b>Le Pitch :</b><br>
    Le grand classique des mobiles des années 90 fait son retour, mais cette fois sous des stroboscopes ! Dans <i>Neon Snake</i>, oubliez les pixels grisâtres : préparez-vous à une décharge visuelle électrisante et rétro-futuriste.<br><br>
    <b>Votre Mission :</b><br>
    Guidez votre serpent lumineux à travers la grille, dévorez les orbes d'énergie pour grandir et battez votre propre record. Mais attention : plus vous rallongez, plus l'espace se réduit et la moindre collision avec les murs ou votre propre queue vous sera fatale !<br><br>
    <b>Ce qui vous attend :</b><br>
    • Un gameplay intemporel et ultra-addictif avec un style graphique synthwave / néon.<br>
    • Des commandes réactives pour des réflexes mis à rude épreuve.<br>
    • Une seule règle d'or : <i>Si vous commencez à vous mordre la queue... ce n'est pas un concept philosophique, c'est juste la fin de la partie !</i>`,
    screens: [
      'images/screens/neonsnake/1.png',
      'images/screens/neonsnake/2.png',
      'images/screens/neonsnake/3.png',
    ],
  },
  {
    img: 'jaquette/leblob.png',
    title: 'Le Blob',
    desc: "Un Blob glissant en quête de flocons d'avoine. Une quête pas très épique, mais nourrissante.",
    link: 'jeux/leblob/index.html',
    genre: 'Plateforme',
    tags: ['Plateforme', 'Aventure', 'Glitch'],
    date: '06/08/2025',
    iso: '2025-08-06',
    descLong: `<b>Le Pitch :</b><br>
    Incarnez une petite gelée verte particulièrement gourmande dans <i>Le Blob</i> ! Ce jeu de plateforme rétro en pixel art vous met dans la peau d'un organisme unicellulaire en quête permanente de son encas préféré : les flocons d'avoine.<br><br>
    <b>Votre Mission :</b><br>
    Traversez les niveaux, sautez de plateforme en plateforme, esquivez les monstres volants et ramassez jusqu'au dernier flocon pour valider votre progression.<br><br>
    <b>Mode bonus - Le Jump :</b><br>
    Envie de tester vos réflexes ? Découvrez le mode Jump ! Grimpez le plus haut possible dans un défi vertical où les plateformes disparaissent immédiatement après que vous avez sauté dessus. Pas le temps de réfléchir, il faut foncer !<br><br>
    <b>Ce qui vous attend :</b><br>
    • Une aventure de plateforme colorée et attachante.<br>
    • Deux modes de jeu distincts pour varier les plaisirs et les défis.<br>
    • Une seule règle d'or : <i>Si une plateforme s'effondre sous vos pieds... c'est le moment de sauter, pas de prendre un chewing-gum !</i>`,
    screens: [
      'images/screens/leblob/1.png',
      'images/screens/leblob/2.png',
      'images/screens/leblob/3.png',
    ],
  },
  {
    img: 'jaquette/rastajump.png',
    title: 'Rasta Jump',
    desc: "Un rasta qui saute. Voilà. La vie est parfois une histoire simple.",
    link: 'jeux/rastajump/index.html',
    genre: 'Plateforme',
    tags: ['Plateforme', 'Arcade'],
    date: '15/06/2025',
    iso: '2025-06-15',
    descLong: `<b>Le Pitch :</b><br>
    Oubliez le dinosaure gris du navigateur quand internet plante ! Dans <i>Rasta Jump</i>, vous incarnez un rasta lancé dans une course folle à travers le désert, rythmé par le son et les bons vibes.<br><br>
    <b>Votre Mission :</b><br>
    Gardez le rythme et enchaînez les sauts au millimètre près ! Esquivez tous les obstacles qui se dressent sur votre route : pieds de weed, feuilles de cannabis traîtresses, enceintes Sound System et cactus isolés. Un faux pas et la musique s'arrête net.<br><br>
    <b>Ce qui vous attend :</b><br>
    • Un runner infini ultra-addictif et nerveux, idéal pour tester vos réflexes.<br>
    • Une ambiance décalée et colorée inspirée de la culture reggae.<br>
    • Une seule règle d'or : <i>Restez zen, sautez au bon moment... et souvenez-vous que le réseau n'a pas besoin de couper pour prendre du bon temps !</i>`,
    screens: [
      'images/screens/rastajump/1.png',
    ],
  },
  {
    img: 'jaquette/survivhordes.jpg',
    title: "Surviv'Hordes",
    desc: "« Vous les entendez. Il en vient de partout ! » Des zombies. Beaucoup de zombies. On vous a prévenus.",
    link: 'jeux/survivhordes/index.html',
    genre: 'Survie',
    tags: ['Survie', 'Zombies', 'Roguelite'],
    date: '19/12/2024',
    iso: '2024-12-19',
    descLong: `<b>Le Pitch :</b><br>
    L'Outre-Monde n'a jamais été aussi hostile ! Hommage vibrant au mythique jeu de survie de Motion Twin (Hordes), <i>Surviv'Hordes</i> plonge votre citoyen au milieu du désert face à une marée inépuisable de morts-vivants dans un gameplay addictif façon <i>Vampire Survivors</i>.<br><br>
    <b>Votre Mission :</b><br>
    Explorez les terres arides, massacrez des vagues de zombies et gagnez de l'expérience pour débloquer et améliorer vos équipements (béquilles, chiens hargneux, objets de chantier). Chaque seconde compte : plus le temps passe, plus la horde se fait nombreuse et affamée !<br><br>
    <b>Ce qui vous attend :</b><br>
    • Une fusion parfaite entre l'univers culte de Hordes et le genre du roguelite d'action.<br>
    • Des synergies d'armes et d'objets iconiques pour créer le build de survie ultime.<br>
    • N'oubliez pas : <i>Dans le désert, personne ne vous entendra crier... Essayez juste de ne pas mourir dès la première minute !</i>`,
    screens: [
      'images/screens/survivhordes/1.png',
      'images/screens/survivhordes/2.png',
    ],
  },
  {
    img: 'jaquette/galacticdefender.png',
    title: 'Galactic Defender',
    desc: "Shoot 'em up explosif ! Si vous aimez les météorites et les boss coriaces, c'est pour vous.",
    link: 'jeux/galacticdefender/index.html',
    genre: 'Action',
    tags: ['Action', "Shoot'em up", 'Espace'],
    date: '21/11/2024',
    iso: '2024-11-21',
    descLong: `<b>Le Pitch :</b><br>
    Toute grande histoire a ses débuts, et voici un des premiers projet historique de la plateforme ! Dans <i>Galactic Defender</i>, embarquez pour un Shoot 'em up spatial à l'ancienne, brut de décoffrage et plein de nostalgie.<br><br>
    <b>Votre Mission :</b><br>
    Pilotez votre vaisseau au milieu d'un champ d'étoiles, tirez sur tout ce qui bouge et esquivez la flotte ennemie. Pas de fioritures ni de mécaniques complexes : du shoot pur, un compteur de score et trois petites vies pour tenter de survivre.<br><br>
    <b>Ce qui vous attend :</b><br>
    • L'expérience authentique (et sans filtre) d'un des tout premiers jeux développés pour le site.<br>
    • Un gameplay arcade rétro, simple, direct et instantané.<br>
    • <i>C'est peut-être pas du Star Wars, mais hé... ça tire du laser et ça fait 'piou piou', c'est l'essentiel !</i>`,
    screens: [
      'images/screens/galacticdefender/1.png',
    ],
  },
  {
    img: 'jaquette/cartongame.png',
    title: 'Carton Game',
    desc: "Cliquez, optimisez, vendez. Devenez le magnat du carton, la matière la plus excitante depuis le papier bulle.",
    link: 'jeux/cartongame/index.html',
    genre: 'Gestion',
    tags: ['Gestion', 'Clicker', 'Idle'],
    date: '29/10/2024',
    iso: '2024-10-29',
    descLong: `<b>Le Pitch :</b><br>
    Bienvenue dans le monde fascinant, impitoyable et hautement stratégique de l'emballage ! Dans <i>Carton Game</i>, transformez vos clics et votre papier en un véritable empire de la boîte en carton.<br><br>
    <b>Votre Mission :</b><br>
    Produisez des cartons à la chaîne, surveillez les cours du marché pour vendre au prix fort et profitez des événements spéciaux pour liquider vos stocks avec des marges indécentes. Investissez vos profits pour automatiser votre production et devenir le baron incontesté du pliage.<br><br>
    <b>Ce qui vous attend :</b><br>
    • Un mélange addictif d'Idle/Clicker et de spéculation boursière cartonnière.<br>
    • Des événements aléatoires pour pimenter vos ventes au meilleur moment.<br>
    • Une seule règle d'or : <i>Achetez le papier, vendez le carton, et surtout... gardez-en un sous le coude, au cas où ça va couper !</i>`,
    screens: [
      'images/screens/monjeu/1.png',
      'images/screens/monjeu/1.png',
      'images/screens/monjeu/1.png',
    ],
  },
  {
    img: 'jaquette/luminescence.jpg',
    title: 'Luminescence',
    desc: "Notre tout premier jeu. On ramasse des orbes et on évite des obstacles. C'est pas ouf, mais c'est notre bébé.",
    link: 'jeux/luminescence/index.html',
    genre: 'Arcade',
    tags: ['Arcade', 'Collecte', 'Réflexe'],
    date: '28/09/2024',
    iso: '2024-09-28',
    descLong: `<b>Le Pitch :</b><br>
    Voici la relique, le Big Bang, la Genèse ! <i>Luminescence</i> est officiellement le tout premier jeu jamais développé pour le projet ToncPlay. Alors oui, c'est moche, c'est sommaire, mais c'est là que tout a commencé !<br><br>
    <b>Votre Mission :</b><br>
    Guidez votre orbe lumineuse à travers le vide, récoltez les orbes amicales pour faire grimper votre score, et évitez à tout prix les orbes rouges méchantes et les bords du terrain. Rien de plus, rien de moins.<br><br>
    <b>Ce qui vous attend :</b><br>
    • Un morceau d'histoire vidéoludique (à notre échelle) conservé dans son jus original.<br>
    • Un gameplay d'esquive ultra-épuré pour tester votre précision.<br>
    • Une seule règle d'or : <i>Soyez indulgents... il faut bien un premier pas avant de décrocher la lune !</i>`,
    screens: [
      'images/screens/monjeu/1.png',
      'images/screens/monjeu/1.png',
      'images/screens/monjeu/1.png',
    ],
  },
];


const NEWS = [
  {
    img: 'jaquette/beheaded.png',
    title: 'Sortie de BEHEADED',
    date: '13/12/2026',
    text: 'Affûtez vos réflexes et préparez vos esquives, <b>BEHEADED</b> débarque sur ToncPlay !<br><br>Ce jeu de plateforme 2D en pixel art rend un hommage nerveux et frontal à <i>Dead Cells</i>, avec des combats rapides, des sauts millimétrés et cette délicieuse impression de repartir de zéro quand tout part en vrille.<br><br>À vous de voir jusqu\\\'où vous irez avant de perdre la tête !'
  },
  {
    img: 'jaquette/cartono.jpg',
    title: 'Sortie de Cartono',
    date: '02/11/2026',
    text: 'Sortez le scotch et les cutters, <b>Cartono</b> débarque officiellement sur ToncPlay !<br><br>Inspiré des plus grands maîtres de l\'automatisation (façon <i>Factorio</i> ou <i>Shapez.io</i>), plongez dans un univers entièrement conçu en carton brut. Organisez vos lignes de montage, pliez, découpez, assemblez et optimisez vos chaînes de production de boîtes à l\'infini.<br><br>Prêt à bâtir l\'usine éco-responsable ultime ? À vos marques, prêts, emballez !',
  },
  {
    img: 'images/logo.png',
    title: 'Le Forum ToncPlay est en ligne',
    date: '21/10/2026',
    text: 'Le chantier est terminé, la communauté a désormais son QG ! <b>Le Forum ToncPlay</b> ouvre officiellement ses portes.<br><br>Venez partager vos meilleurs scores, signaler des bugs, proposer des idées de jeux ou simplement discuter entre joueurs. Que ce soit pour débattre des meilleures stratégies ou pour glisser une suggestion aux développeurs, cet espace est le vôtre.<br><br>Rejoignez la discussion dès maintenant et faites vivre la communauté !'
  },
  {
    img: 'jaquette/kraken.png',
    title: 'Sortie de Protocole Kraken',
    date: '20/10/2026',
    text: 'Avis aux hackers ! <b>Protocole Kraken</b> débarque sur ToncPlay.<br><br>Infiltrez le datacenter ORPHÉE-9 à bord du drone WISP-4, piratez des serveurs et tentez d\'échapper au terrifiant Spectre-Réseau qui traverse les murs. Améliorez vos compétences au laboratoire et survivez secteur après secteur dans ce jeu d\'arcade nerveux 100% rétro.<br><br>Prêt pour le piratage ? À vos claviers !'
  },
  {
    img: 'jaquette/ailedacier.jpg',
    title: 'Sortie de Aile d\'Acier',
    date: '14/10/2026',
    text: 'Ils ont envahi la <b>Terre</b>, l\'<b>Océan</b> et la <b>Galaxie</b>. Le seul endroit où ils sont pas allés, c\'est chez vous. C\'est réparé : vous êtes en ligne, ils sont en face.<br><br>\n\nVous êtes le <b>dernier pilote de l\'humanité</b>. Ça paraît peu, et techniquement, ça l\'est. Mais personne d\'autre n\'a <b>trois vies</b>, une chaîne qui multiplie les points, et un vaisseau qui <i>se penche quand vous tournez</i>. C\'est exactement le genre de détail qui gagne une guerre. Enfin, on espère.<br><br>\n\n<b>30 secteurs</b>, trois mondes, des boss qui tirent beaucoup et s\'excusent jamais. Des tourelles qui vous préviennent avant de tirer — <i>les dernières personnes polies de l\'univers</i>. Et quand vous aurez tout nettoyé, un <b>mode survie</b> sera là pour vous rappeler que vous n\'êtes pas immortel. Il est patient. Il a des vagues à perpète.<br><br>\n\nDisponible sur <a href="index.html"><b>ToncPlay</b></a>, en un clic.<br><br>\n\nLe générique de fin vous dira « <i>MERCI PILOTE</i> ». Vous n\'êtes pas obligé d\'y répondre. Mais si vous ne le faites pas, <b>on le saura</b>.'
  },
  {
    img: 'jaquette/retropulse.png',
    title: 'Sortie de RetroPulse',
    date: '05/10/2026',
    text: 'Branchez les casques et chauffez vos réflexes, <b>RetroPulse</b> débarque sur ToncPlay !<br><br>Plongez dans un jeu de rythme survitaminé sur une bande-son synthwave rétro-futuriste. Tapotez en tempo, enchaînez les combos et tentez d\\\'atteindre le sommet du classement sans rater une seule note.<br><br>Prêts à faire chauffer le clavier ? Venez tester votre sens du rythme dès maintenant !'
  },
  {
    img:   'jaquette/massecritique.png',
    title: 'Sortie de Masse Critique !',
    date:  '29/09/2026',
    text:  'Enfilez votre combinaison spatiale, <b>Masse Critique</b> débarque sur ToncPlay !<br><br>Incarnez un petit robot propulsé dans le vide intersidéral et tentez de survivre le plus longtemps possible. Récoltez des orbes tout en esquivant météores, satellites en perdition et vaisseaux à la dérive.<br><br>Prêt pour le grand saut spatial ? Venez tester vos réflexes dès maintenant !',
  },
  {
    img:   'jaquette/neonsnake.png',
    title: 'Mise à jour Neon Snake : Visuels flashy & IA barjot !',
    date:  '28/09/2026',
    text:  'Sortez les lunettes de soleil, <b>Neon Snake</b> fait sa mue !<br><br>Au programme : une <b>refonte graphique</b> avec des néons encore plus éclatants, et de <b>nouveaux challenges</b> dont un duel hilarant contre notre toute nouvelle IA complètement imprévisible.<br><br>Venez tester vos réflexes !',
  },
  {
     img:   'jaquette/suivezleguide.jpg',
     title: 'Sortie de Suivez le Guide',
     date:  '27/09/2026',
     text: `<b>Ils sont mignons, ils sont obéissants... mais ils sont très bêtes.</b><br><br>Découvrez notre nouveau jeu de réflexion rétro ! Vous devez gérer une tribu de petits suicidaires ambulants. Distribuez les rôles : le creuseur, le bâtisseur, le bloqueur. Un seul mauvais choix et c'est la compote collective.<br><br><i>Bref, c'est vous le chef, chef. Ne les laissez pas faire n'importe quoi !</i>`,
  },
  {
    img: 'jaquette/taxirush.jpg',
    title: 'Sortie de Taxi Rush',
    date: '22/09/2026',
    text: `<b>Taxi Rush est là !</b> Notre nouveau jeu d'arcade 3D est en ligne. Embarquez vos clients, évitez les platanes et gardez les yeux sur la route.`,
  },
  {
    img: 'jaquette/donjonbaluchon.png',
    title: 'Sortie de Donjon & Baluchon !',
    date: '17/09/2026',
    text: `Donjon & Baluchon est enfin disponible ! Oubliez les dragons : incarnez un chevalier, poussez vos sacs à travers 25 donjons et créez vos propres casse-têtes grâce à l éditeur inclus.`,
  },
  {
    img: 'jaquette/sliderobot.png',
    title: 'Sortie de Slide Robot !',
    date: '17/06/2026',
    text: `Sortie de Slide Robot : un jeu de réflexion mécanique et stratégique où la logique est votre seule alliée, même si, à un moment donné, on a tous juste envie de cliquer partout en espérant que ça passe.`,
  },
  {
    img: 'jaquette/cafetycoon.png',
    title: 'Sortie de Café Tycoon',
    date: '09/06/2026',
    text: `Cultivez. Préparez. Progressez. Bienvenue dans Coffee Tycoon !`,
  },
  {
    img: 'jaquette/survivhordes.jpg',
    title: "Mise à jour Surviv'Hordes",
    date: '21/02/2026',
    text: `<b>Flash Maj 1.2 : Plus propre, plus moche, plus riche.</b><br><br>
    On a ouvert le capot avec Roger (l'IA) et voici ce qui en est tombé :<br><br>
    • <b>L'Oseille :</b> Arrivée de la boutique. Devenez riche (en pixels uniquement, désolé).<br>
    • <b>Le Nécrologe :</b> Nouveaux zombies et un Boss. Plus fluides, mais toujours aussi malpolis.<br>
    • <b>Option Jardinage :</b> Sort « Tondeuse à Gazon ». C'est propre, mais c'est n'importe quoi.<br>
    • <b>Couteau à dents :</b> Skinner ou Bowie... peu importe, ça tranche sec.<br>
    • <b>Relooking :</b> Une « Page d'Âme » pour vos stats et un Bichon qui marche enfin comme un vrai chien.<br>
    • <b>SAV :</b> La Bombe à eau donne enfin de l'XP. On n'est pas une association caritative pour zombies.<br><br>
    <i>C'est en ligne, c'est gratuit, et c'est garanti sans gluten.</i><br><br>
    <i>Le changelog complet est dispo directement sur Surviv'Hordes. C'est un peu long à lire, mais c'est toujours mieux que la notice d'un buffet suédois.</i>`,
  },
  {
    img: 'jaquette/deadzonebastion.jpg',
    title: 'Mise à jour Dead Zone Bastion',
    date: '04/02/2026',
    text: `On a revu la copie ! Voici les changements sur Dead Zone Bastion (garantis sans conservateurs, mais avec beaucoup de zombies).<br><br>
    <b>Côté Castagne</b><br>
    • Soldes : Le Tir Multiple coûte désormais le même prix que le % Critique. C'est cadeau.<br>
    • Nouveauté : Arrivée du sort Cercle de flèche et de ses options au labo.<br>
    • Équilibrage : La vitesse d'attaque baisse drastiquement et les PV des boss deviennent exponentiels. C'est plus dur ? Oui, c'est le concept.<br>
    • Prison : Temps de recharge plus long et les ennemis ne font plus de dégâts quand ils sont sous Prison.<br><br>
    <b>Nos amis les monstres</b><br>
    • Casting : Deux nouveaux zombies font leur entrée.<br>
    • Espionnage : Cliquez sur un ennemi pour voir son nom et ses stats. Utile pour savoir qui va vous manger.<br>
    • Pognon : Les boss lâchent plus de diamants. Les zombies aussi, mais attention : s'ils traînent par terre, ils disparaissent. Un peu comme votre dignité après une défaite.<br><br>
    <b>Confort de jeu</b><br>
    • Turbo : Ajout de la Vitesse X3 et des raccourcis clavier.<br>
    • Look : Nouveau fond d'écran, nouveau pointeur et correction des fautes qui piquaient les yeux.<br><br>
    Prêt à retourner au charbon ? On vous attend en jeu !`,
  },
  {
    img: 'jaquette/deadzonebastion.jpg',
    title: 'Sortie de Dead Zone Bastion',
    date: '25/01/2026',
    text: `Le Projet ToncPlay vient de lâcher Dead Zone Bastion. Le concept ? On vous donne une tour, des diamants et beaucoup de problèmes qui grognent.<br><br>
    C'est simple : vous améliorez votre Bastion au labo, ou vous servez de buffet à volonté pour zombies en manque d'affection. À vous de voir.<br><br>
    Dead Zone Bastion : c'est du pixel, c'est du stress, et c'est surtout beaucoup plus simple que d'expliquer à sa grand-mère comment vider le cache de son navigateur. Jouez maintenant !`,
  },
  {
    img: 'jaquette/neonsnake.png',
    title: 'Sortie de Neon Snake',
    date: '06/01/2026',
    text: `Pour les 1 an de ToncPlay, on aurait pu vous offrir un voyage sur Mars ou un NFT d'art abstrait. On a préféré faire mieux : déterrer notre tout premier projet, le Snake, et lui offrir une cure de jouvence.<br><br>
    C'est le jeu par lequel tout a commencé, l'ADN brut du Projet ToncPlay, remis au goût du jour. Pas de chichis, juste un serpent, des pixels et ce plaisir nostalgique de ne surtout pas se mordre la queue.`,
  },
  {
    img: 'jaquette/leblob.png',
    title: 'Sortie de Le Blob',
    date: '06/08/2025',
    text: `Dans un monde où les céréales sont rares et gluantes, un être mou s'élève.<br><br>
    Et cet être… c'est toi.<br><br>
    Oui, toi, le Blob.<br><br>
    Pas très rapide, pas très net, mais drivé par une seule obsession : les flocons d'avoine.<br><br>
    C'est un jeu de plateforme, tu sautes, tu glisses, tu baves un peu, et tu récupères des flocons comme si ta vie en dépendait. (Spoiler : c'est peut-être le cas.)<br><br>
    Chaque niveau est une ode au gluten lent, chaque obstacle un rappel que la gravité n'aime pas les blobs. Mais tu es tenace, et surtout, t'as faim.<br><br>
    Bref : c'est du Blob, c'est de la plateforme, c'est de l'avoine. Et c'est probablement le seul jeu au monde où on peut tomber dans le vide en criant : « Mais pourquoi j'ai pas pris du quinoa ?! »`,
  },
  {
    img: 'jaquette/cartongame.png',
    title: 'Mise à jour Carton Game',
    date: '02/08/2025',
    text: `Attention les mirettes, on a dépoussiéré le site avec une mise à jour visuelle qui claque, même si on n'avait qu'un rouleau de scotch et un feutre.<br><br>
    On a regroupé toutes les fonctionnalités sur la page « Jeu » pour que vous ne vous perdiez plus comme un dahu dans la forêt du web.<br><br>
    Et, cerise sur le carton, on a mis à jour les succès ! C'est le moment de prouver que vous êtes un as du clic, ou du moins, un amateur éclairé du carton.`,
  },
  {
    img: 'jaquette/rastajump.png',
    title: 'Sortie de Rasta Jump',
    date: '15/06/2025',
    text: `Petit jeu de saut avec un Rasta en mascotte ! Pourquoi pas ?<br><br>
    Création de toutes les images et de quelques lignes de code pour un résultat simple mais satisfaisant.`,
  },
  {
    img: 'images/logo.png',
    title: 'Création du site Projet ToncPlay',
    date: '06/01/2025',
    text: `« Un projet sans site, c'est comme une pizza sans fromage : ça existe, mais c'est triste. »<br><br>
    Alors voilà, on a fait un site. Paf.<br><br>
    Tous nos jeux gratuits réunis au même endroit, parce que :<br>
    • C'est plus propre.<br>
    • C'est plus classe.<br>
    • Et surtout, on avait envie de cliquer sur notre propre logo.<br><br>
    Le Projet ToncPlay a maintenant un QG digital pour stocker des pixels, des idées étranges, et potentiellement un bug ou deux (offerts).<br><br>
    Allez viens, c'est gratuit, c'est bizarre, c'est ToncPlay.`,
  },
  {
    img: 'jaquette/survivhordes.jpg',
    title: "Mise à jour Surviv'Hordes 1.1",
    date: '02/01/2025',
    text: `Mise à jour 1.1 — Attention où tu mets les pieds… les ruines arrivent.<br><br>
    On a revu la difficulté à la baisse, histoire que ton clavier ne parte pas en grève au bout de cinq minutes. Mais ne te détends pas trop vite : de nouvelles mécaniques viennent mettre du piment dans ta survie.<br><br>
    <b>Les Boss débarquent.</b> Et comme tout boss qui se respecte, ils ne repartent pas sans laisser un petit cadeau :<br>
    • À leur mort, une ruine apparaît.<br>
    • Ces ruines, c'est pas de la déco façon « ambiance château hanté » : elles génèrent des vagues de zombies prêts à te mordre les chaussettes.<br><br>
    <b>Nouveaux sorts passifs au menu :</b><br>
    • <b>Kit du Bricoleur :</b> un petit gadget bien pensé qui balance un projectile rebondissant. Idéal pour les couloirs étroits ou impressionner ta belle-famille.<br>
    • <b>Bichon Maltais à trois pattes :</b> il te suit partout, il mord les zombies, il boite un peu, mais il t'aime d'un amour pur et féroce. Et franchement, t'as besoin de ça dans ta vie.`,
  },
  {
    img: 'jaquette/survivhordes.jpg',
    title: "Sortie de Surviv'Hordes",
    date: '19/12/2024',
    text: `Hommage pas très propre à Hordes.fr — avec du sang, du sable et du pixel.<br><br>
    Tu te souviens de Hordes.fr ? Ce bon vieux jeu où tu crevais de soif, de faim, ou d'un coup de pelle d'un voisin un peu trop motivé ?<br><br>
    Ben voilà. On lui a rendu hommage. Mais façon roguelike-survivor, version 2025, avec des zombies, du loot, des vagues, et beaucoup moins d'organisation communautaire (on a viré le forum, t'inquiète).<br><br>
    C'est inspiré de Vampire Survivors, mais ça sent le désert, la poussière et la paranoïa.<br><br>
    Tu survis, tu claques, tu recommences — en espérant looter un truc utile avant de servir de repas. Ici, pas de tour de garde ni de plan de construction, juste toi, un flingue et quelques regrets.`,
  },
  {
    img: 'jaquette/galacticdefender.png',
    title: 'Sortie de Galactic Defender',
    date: '21/11/2024',
    text: `ToncPlay présente : Le shoot'em up qui fait transpirer les pixels.<br><br>
    Tu veux du calme ? Va jardiner. Ici, c'est du shoot'em up survitaminé, version ToncPlay. Pas de pause, pas de sieste, juste toi, des ennemis en sueur, et des météorites qui te jugent.<br><br>
    • Dézinguer des hordes d'ennemis comme si t'étais dans une pub pour de la lessive (mais en plus explosive).<br>
    • Esquiver des météorites comme Matrix version grotte spatiale.<br>
    • Affronter des boss aussi charismatiques qu'un politicien en campagne… mais avec beaucoup plus de dégâts et moins de promesses.<br><br>
    Ton objectif ? Survivre. Tirer. Hurler un peu. Et recommencer.<br><br>
    Un jeu 100% arcade, 0% gluten, avec juste ce qu'il faut de rage et de bruitages bizarres. Appuie sur start. Et serre les fesses.`,
  },
  {
    img: 'jaquette/cartongame.png',
    title: 'Sortie de Carton Game',
    date: '29/10/2024',
    text: `Oublie les diamants, l'or ou les NFT moches : l'avenir, c'est le carton.<br><br>
    Dans ce jeu cliqueur hautement recyclable, tu incarnes un magnat du carton, prêt à transformer du pauvre papier en empire du packaging.<br><br>
    • Tu chopes du papier.<br>
    • Tu le presses, tu le plies, tu le cartonnes.<br>
    • Et tu vends ça à prix d'or aux rois de la livraison express.<br><br>
    Optimise tes machines, débloque des améliorations débiles (genre presse à hamster ou intelligence artificielle en carton), et grimpe jusqu'au sommet de la chaîne logistique mondiale.<br><br>
    Bref, deviens l'empereur de l'emballage, sans jamais sortir de ton fauteuil.`,
  },
  {
    img: 'jaquette/luminescence.jpg',
    title: 'Sortie de Luminescence',
    date: '28/09/2024',
    text: `ToncPlay : le premier jeu, le premier bug, la première larme.<br><br>
    Tout a commencé par une idée générée par une intelligence artificielle. Et au lieu de l'ignorer poliment comme on fait avec les idées cheloues de tonton Francis, on l'a faite. À la main. Avec du JavaScript, des cafés froids, et Google ouvert en triple écran.<br><br>
    C'est notre toute première expérience. Notre premier jeu. Et potentiellement le premier projet à faire crasher ton navigateur avec le sourire.<br><br>
    Un jeu modeste, un peu bancal, mais bourré de curiosité, d'envie et d'effets sonores douteux.<br><br>
    Bref : un projet d'apprentissage, de fun, et de pixels pas trop mal alignés.`,
  },
];


/* ============================================================
   3. GENRE_ORDER — ordre des boutons de filtre sur la page Jeux
   ============================================================ */
const GENRE_ORDER = ['Action', 'Arcade', 'Réflexion', 'Plateforme', 'Gestion', 'Survie'];


/* ============================================================
   4. GENRE_STYLES — couleur du badge de chaque genre
   ------------------------------------------------------------
   Pour créer un nouveau genre :
   1. Ajoutez son nom dans GENRE_ORDER (ci-dessus).
   2. Ajoutez ses couleurs ici (color = texte, bg = fond,
      border = bordure — utilisez des valeurs rgba semi-
      transparentes pour rester dans l'esprit du design).
   Note : un jeu déclaré avec un genre inconnu de cette liste
   est toléré : il apparaîtra automatiquement en fin de filtres
   avec la couleur accent par défaut.
   ============================================================ */
const GENRE_STYLES = {
  'Action':     { color: '#ff7a6b', bg: 'rgba(255,122,107,.1)',  border: 'rgba(255,122,107,.32)' },
  'Arcade':     { color: '#ffd166', bg: 'rgba(255,209,102,.09)', border: 'rgba(255,209,102,.3)'  },
  'Réflexion':  { color: '#6bb6ff', bg: 'rgba(107,182,255,.09)', border: 'rgba(107,182,255,.3)' },
  'Plateforme': { color: '#c39bff', bg: 'rgba(195,155,255,.09)', border: 'rgba(195,155,255,.3)' },
  'Gestion':    { color: '#ff9f6b', bg: 'rgba(255,159,107,.09)', border: 'rgba(255,159,107,.3)' },
  'Survie':     { color: '#00e676', bg: 'rgba(0,230,118,.09)',   border: 'rgba(0,230,118,.32)'  },
};