# Tester une manette PS3 en magasin

1. Sur le PC, ouvrez le fichier dans Chrome ou Edge. Branchez une seule manette avec un câble mini-USB de données. Choisissez **PlayStation** puis **PS3**.
2. Choisissez **DualShock 3**, **SIXAXIS** ou **Compatible** pour le rapport.
3. Cliquez sur **Connexion USB directe**, choisissez **PLAYSTATION(R)3 Controller** dans la fenêtre du navigateur et validez. Appuyez sur **PS**, puis sur **Croix** et **Rond**. Vérifiez que le dessin réagit et que l’état passe à **Touches actives**. La présence du nom dans le sélecteur indique seulement que le navigateur voit la manette.
4. Appuyez sur chaque touche puis relâchez-la. Enfoncez L2 et R2 à fond. Faites deux tours lents avec chaque stick en suivant la butée. Posez la manette et mesurez la dérive au repos pendant trois secondes. Si une anomalie apparaît, refaites les mesures avant de conclure.
5. Ouvrez **Rapport SAV (PDF)**, scannez la référence produit, relevez le numéro de série et complétez la décision. Choisissez **Défaut** pour le groupe concerné puis cochez les touches en panne. Téléchargez le rapport avant de quitter ou de changer de méthode de lecture.

## La manette apparaît mais les touches ne répondent pas

- Si **Détectée** reste affiché, cliquez sur **Essayer le pilote Windows**. Si la connexion directe échoue, utilisez directement la liste à côté du modèle. En cas de changement de méthode, conservez d’abord le PDF de tout dossier déjà commencé.
- Appuyez sur Croix puis sélectionnez la manette dans la liste. Une manette PS3 avec un pilote XInput peut porter un nom Xbox. Vérifiez que chaque touche correspond au dessin. Un pilote peut intercepter la touche PS.
- Si rien ne réagit, appuyez sur **Windows + R**, saisissez `joy.cpl`, ouvrez **Propriétés** de la manette et essayez plusieurs boutons dans l’onglet de test. Vérifiez également le câble mini-USB et essayez un autre port USB.
- Si les boutons réagissent sous Windows, revenez sur la fenêtre du navigateur, cliquez sur la page, appuyez sur Croix puis vérifiez la liste des manettes. Si les touches restent muettes, vérifiez le pilote du poste. Pour une manette Sony officielle, consultez le [guide DsHidMini en mode XInput](https://docs.nefarius.at/projects/DsHidMini/v3/How-to-Install/). Aucun pilote n’est installé par la page.
- En l’absence de données exploitables, gardez les contrôles en **Non testé**. L’absence de signal ne permet pas de diagnostiquer une panne.

## Compatibilité

Le mode WebHID cible l’identifiant Sony 054c:0268. Il lit les rapports natifs 01 et tente une lecture du rapport de fonctionnalité 00 sur les pilotes SIXAXIS compatibles en l’absence de signal natif. Aucune écriture d’appairage ou d’étalonnage. La lecture par le pilote accepte les manettes standard et la disposition native de 17 boutons sur les périphériques identifiés PS3. Le fonctionnement des copies et des adaptateurs peut varier.

Les vibrations nécessitent un pilote qui les expose au navigateur et une confirmation du vendeur. Elles sont désactivées en lecture USB directe et sur SIXAXIS. Le niveau de charge est indicatif et disponible uniquement si le rapport USB le transmet. Les capteurs de mouvement et la pression des boutons de façade ne sont pas mesurés.

## Vérification

Exécuter `node --test tests/*.test.js` puis `npm run build:prod`. Les tests emploient des signaux simulés. Vérifier les deux méthodes sur une manette de référence avant utilisation en magasin.

Références des formats de données

- [SDL, prise en charge PS3 et SIXAXIS](https://github.com/libsdl-org/SDL/blob/main/src/joystick/hidapi/SDL_hidapi_ps3.c)
- [DsHidMini, rapport de fonctionnalité SIXAXIS](https://github.com/nefarius/DsHidMini/blob/master/driver/HID.FeatureReport.c)

## Atelier Windows en V12

Si la manette reste silencieuse après les lectures F2 et F5, le navigateur essaie d’activer les entrées avec les commandes F4 du projet [DS3 Input and Report Inspector](https://github.com/lewy20041/DS3_Input_And_Report_Inspector). Si le pilote bloque la lecture, le [pack Windows](atelier/LIRE-MOI.txt) permet de travailler avec WinUSB. Le pilote reste à installer manuellement via [Zadig](https://zadig.akeo.ie/) sur la seule manette Sony 054C:0268. Ce changement peut interrompre son usage classique sur ce PC.

Le dossier atelier doit contenir le fichier autonome Manettes_SAV_V12.html fourni dans le pack. Le choix 1 de Lancer_SAV.cmd ouvre un serveur local temporaire sur 127.0.0.1 et transmet les entrées au diagnostic. Le choix 2 lance séparément l’inspecteur original de lewy20041 (licence MIT, fichier Inspecteur_DS3.py, objet Git 1a0110880928a34d5b27fb416be1e811e99f4c6f). Lire le [guide des sticks](https://www.reddit.com/r/ControllerRepair/comments/1u98yhj/dualshock_3_calibration_mini_guide/) et sauvegarder avec **Dump → File** avant d’utiliser les fonctions de calibration de cet outil. L’enregistrement est manuel. Le diagnostic reste indépendant de cette opération.
