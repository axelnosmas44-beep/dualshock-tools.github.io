# Tester une manette PS3 en magasin

1. Sur le PC, ouvrez la page dans Chrome ou Edge. Branchez une manette avec un câble mini-USB de données et choisissez **PlayStation** puis **PS3**.
2. Choisissez **DualShock 3**, **SIXAXIS** ou **Compatible**. Si la manette apparaît dans la liste, sélectionnez-la et appuyez sur une touche. Un pilote peut afficher un nom Xbox ou XInput. Vérifiez la correspondance des touches avant de poursuivre.
3. Si elle n’apparaît pas, essayez **Connexion USB directe**. Sélectionnez la manette Sony et appuyez sur PS. Si la liste du pilote a déjà été utilisée, cliquez sur **Nouvelle manette** avant de changer de méthode. Cette action efface le dossier en cours.
4. Appuyez sur chaque touche puis relâchez-la. Enfoncez L2 et R2 à fond. Faites deux tours lents avec chaque stick en suivant la butée. Posez la manette et mesurez la dérive au repos pendant trois secondes. Si une anomalie apparaît, refaites les mesures avant de conclure.
5. Ouvrez **Rapport SAV (PDF)**, scannez la référence produit et saisissez le numéro de série. Vérifiez les résultats. Choisissez **Défaut** pour le groupe concerné puis cochez les touches en panne. Téléchargez le rapport avant de quitter.

## Limites

- Le mode USB direct utilise WebHID avec l’identifiant Sony 054c:0268. Seuls les rapports natifs 01 complets sont interprétés. Les lectures F2 et F5 demandent la communication USB. Aucun réglage d’appairage ou d’étalonnage n’est écrit.
- Le mode pilote accepte la disposition standard de la Gamepad API. Sous Windows, [DsHidMini en mode XInput](https://docs.nefarius.at/projects/DsHidMini/v3/How-to-Install/) est une possibilité pour les modèles Sony officiels. Les copies et adaptateurs ne sont pas garantis. Aucun pilote n’est installé par cette application.
- Si aucun signal n’arrive, vérifiez le câble et le pilote. Une saisie manuelle reste disponible dans le mode PS3. Une commande inaccessible ne prouve pas une panne.
- Selon le pilote, le bouton PS peut être intercepté et la course des gâchettes réduite à deux états. Le test de vibration nécessite un pilote qui expose cette fonction au navigateur et une confirmation du vendeur. Il est désactivé sur SIXAXIS et en lecture USB directe.
- Les repères des sticks sont ceux du [diagnostic Xbox](SAV-XBOX.md). Ils sont indicatifs. Le niveau de batterie, la pression des boutons de façade et les capteurs de mouvement ne sont pas mesurés.

## Vérification

Exécuter `node --test tests/*.test.js` puis `npm run build:prod`. Avant mise en service, contrôler les deux modes avec une manette de référence et scanner un tirage papier en magasin.
